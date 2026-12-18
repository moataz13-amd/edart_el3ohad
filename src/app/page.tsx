"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Lock,
  ArrowDownLeft,
  ArrowUpRight,
  ClockAlert,
  Volume2,
  Wallet,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { getSupabaseClient } from "@/lib/supabase/client";
import type {
  DashboardSummaryView,
  PersonCandidate,
  VoiceParseResult,
} from "@/lib/types/database";
import { CATEGORY_THEMES } from "@/lib/constants/theme";
import { CategoryTile } from "@/components/father/CategoryTile";
import { GiantMicButton } from "@/components/father/GiantMicButton";
import { QuickCameraButton } from "@/components/father/QuickCameraButton";
import { SpokenConfirmModal } from "@/components/father/SpokenConfirmModal";
import { PhotoPickModal } from "@/components/father/PhotoPickModal";
import { UndoToast } from "@/components/father/UndoToast";
import { NumeralText } from "@/components/shared/NumeralText";
import { ConnectionStatusDot } from "@/components/shared/ConnectionStatusDot";
import { PinPadModal } from "@/components/admin/PinPadModal";
import { VoiceRecorder } from "@/lib/services/voiceRecorder";
import { parseVoiceAudio } from "@/lib/services/voiceParser";
import {
  saveConfirmedVoiceEntry,
  undoSavedVoiceEntry,
  type SavedVoiceRecord,
} from "@/lib/services/voiceSave";
import { voiceSpeaker } from "@/lib/services/voiceSpeaker";
import { soundEffects } from "@/lib/services/soundEffects";
import { arabicFuzzyMatch } from "@/lib/utils/arabicFuzzyMatch";

const EMPTY_SUMMARY: DashboardSummaryView = {
  user_id: "",
  today_custodies_total: 0,
  today_cash_received_total: 0,
  off_schedule_count: 0,
  off_schedule_total: 0,
  today_trips_cash_total: 0,
  open_loans_count: 0,
  open_loans_remaining_total: 0,
  suppliers_total_payable: 0,
  suppliers_total_receivable: 0,
  today_daily_net: 0,
};

export default function FatherHomePage() {
  const router = useRouter();
  const {
    configured,
    session,
    user,
    authLoading,
    contacts,
    suppliers,
    refreshDirectory,
    dataVersion,
    bumpDataVersion,
  } = useApp();

  const [summary, setSummary] = useState<DashboardSummaryView>(EMPTY_SUMMARY);
  const [pinModalOpen, setPinModalOpen] = useState(false);

  // Voice recording pipeline states
  const recorderRef = useRef<VoiceRecorder | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [pendingDraft, setPendingDraft] = useState<Record<string, unknown> | null>(
    null
  );

  // Confirmation / photo pick / undo states
  const [parseResult, setParseResult] = useState<VoiceParseResult | null>(null);
  const [photoCandidates, setPhotoCandidates] = useState<PersonCandidate[]>([]);
  const [photoPickOpen, setPhotoPickOpen] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState<PersonCandidate | null>(
    null
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<SavedVoiceRecord | null>(null);
  const [undoVisible, setUndoVisible] = useState(false);

  const loadSummary = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setSummary(EMPTY_SUMMARY);
      return;
    }

    const { data, error } = await supabase
      .from("v_dashboard_summary")
      .select("*")
      .maybeSingle();

    if (!error && data) {
      setSummary(data as DashboardSummaryView);
    }
  }, [user]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary, dataVersion]);

  const buildHomeSummarySpeech = useCallback(() => {
    const custodyTotal =
      Number(summary.today_custodies_total) +
      Number(summary.today_cash_received_total);
    const parts = [
      `النهاردة العهد والمقبوضات ${custodyTotal} جنيه.`,
      `نقدي النقلات ${summary.today_trips_cash_total} جنيه.`,
      `الموردين لينا ${summary.suppliers_total_receivable} جنيه، وعلينا ${summary.suppliers_total_payable} جنيه.`,
      `السلفات المفتوحة ${summary.open_loans_remaining_total} جنيه.`,
    ];
    if (summary.off_schedule_count > 0) {
      parts.push(
        `خلي بالك: فيه ${summary.off_schedule_count} مبلغ وصل في غير معاده.`
      );
    }
    return parts.join(" ");
  }, [summary]);

  const handlePersonCheckAndConfirm = useCallback(
    (result: VoiceParseResult) => {
      if (
        result.follow_up_question_ar &&
        result.missing_fields.length > 0 &&
        result.intent !== "unknown"
      ) {
        setPendingDraft(result.data);
        voiceSpeaker.speak(
          result.follow_up_question_ar,
          result.audio_base64,
          () => {
            void startRecording();
          }
        );
        return;
      }

      setPendingDraft(null);
      setParseResult(result);
      setSelectedPerson(null);

      const d = result.data ?? {};
      let matchQuery: string | null = null;
      let pool: Array<{
        id: string;
        name: string;
        avatar_url: string | null;
        kind: "contact" | "supplier";
      }> = [];

      if (result.intent === "supplier_ledger") {
        matchQuery = (d.supplier_name as string) || null;
        pool = suppliers.map((s) => ({
          id: s.id,
          name: s.name,
          avatar_url: s.avatar_url,
          kind: "supplier",
        }));
      } else if (
        result.intent === "trip" ||
        result.intent === "loan" ||
        result.intent === "daily_log"
      ) {
        matchQuery =
          (d.driver_name as string) || (d.person_name as string) || null;
        pool = contacts.map((c) => ({
          id: c.id,
          name: c.full_name,
          avatar_url: c.avatar_url,
          kind: "contact",
        }));
      }

      if (matchQuery && pool.length > 0) {
        const match = arabicFuzzyMatch(matchQuery, pool);
        if (match.ambiguous.length >= 2) {
          setPhotoCandidates(match.ambiguous);
          setPhotoPickOpen(true);
          voiceSpeaker.speak("تقصد مين؟ دوس على صورته.");
          return;
        }
        if (match.best) {
          setSelectedPerson(match.best);
        }
      }

      setConfirmOpen(true);
      voiceSpeaker.speak(result.confirmation_speech, result.audio_base64);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [contacts, suppliers]
  );

  const startRecording = useCallback(async () => {
    if (!session?.access_token) {
      soundEffects.playError();
      voiceSpeaker.speak("لازم تسجيل الدخول الأول من أيقونة القفل فوق");
      return;
    }

    voiceSpeaker.stop();
    try {
      const recorder = new VoiceRecorder();
      recorderRef.current = recorder;
      await recorder.start((level) => setAudioLevel(level));
      soundEffects.playStartRecord();
      setIsRecording(true);
    } catch (err) {
      console.error("Mic error:", err);
      soundEffects.playError();
      voiceSpeaker.speak("افتح إذن الميكروفون عشان أسمعك");
      setIsRecording(false);
    }
  }, [session?.access_token]);

  const stopAndParseRecording = useCallback(async () => {
    const recorder = recorderRef.current;
    if (!recorder || !session?.access_token) return;

    setIsRecording(false);
    setAudioLevel(0);
    soundEffects.playStopRecord();
    setIsProcessing(true);

    try {
      const recorded = await recorder.stop();
      recorderRef.current = null;

      if (recorded.durationMs < 350 || recorded.blob.size < 200) {
        soundEffects.playError();
        voiceSpeaker.speak("ملحقتش أسمعك، دوس تاني واتكلم");
        return;
      }

      const result = await parseVoiceAudio({
        audioBlob: recorded.blob,
        mimeType: recorded.mimeType,
        accessToken: session.access_token,
        contacts: contacts.map((c) => ({
          id: c.id,
          full_name: c.full_name,
          role: c.role,
        })),
        suppliers: suppliers.map((s) => ({
          id: s.id,
          name: s.name,
        })),
        pendingDraft,
      });

      handlePersonCheckAndConfirm(result);
    } catch (err) {
      console.error("Voice parse error:", err);
      soundEffects.playError();
      const msg =
        err instanceof Error && err.message.trim()
          ? err.message
          : "حصلت مشكلة في تحليل الصوت، جرب تاني";
      voiceSpeaker.speak(msg);
    } finally {
      setIsProcessing(false);
    }
  }, [
    session?.access_token,
    contacts,
    suppliers,
    pendingDraft,
    handlePersonCheckAndConfirm,
  ]);

  const handleMicPress = () => {
    if (isRecording) {
      void stopAndParseRecording();
    } else {
      void startRecording();
    }
  };

  const handlePhotoPicked = (person: PersonCandidate) => {
    setSelectedPerson(person);
    setPhotoPickOpen(false);
    setConfirmOpen(true);
    if (parseResult) {
      voiceSpeaker.speak(
        parseResult.confirmation_speech,
        parseResult.audio_base64
      );
    }
  };

  const handleConfirmSave = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user || !parseResult) return;

    setSaving(true);
    try {
      const saved = await saveConfirmedVoiceEntry(
        supabase,
        user.id,
        parseResult,
        selectedPerson?.id ?? null,
        selectedPerson?.name ?? null
      );
      setConfirmOpen(false);
      setParseResult(null);
      setSelectedPerson(null);
      setLastSaved(saved);
      setUndoVisible(true);
      soundEffects.playSaveSuccess();
      voiceSpeaker.speak("تمام اتحفظت. لو غلطت دوس الأصفر");
      bumpDataVersion();
      void refreshDirectory();
    } catch (err) {
      console.error("Save error:", err);
      soundEffects.playError();
      voiceSpeaker.speak("حصلت مشكلة في الحفظ، جرب تاني");
    } finally {
      setSaving(false);
    }
  };

  const handleUndo = async () => {
    const supabase = getSupabaseClient();
    setUndoVisible(false);
    if (!supabase || !lastSaved) return;
    try {
      await undoSavedVoiceEntry(supabase, lastSaved);
      soundEffects.playTap();
      voiceSpeaker.speak("تمام اتلغت");
      setLastSaved(null);
      bumpDataVersion();
    } catch {
      soundEffects.playError();
    }
  };

  const handleRetry = () => {
    voiceSpeaker.stop();
    setConfirmOpen(false);
    setParseResult(null);
    setSelectedPerson(null);
    setPendingDraft(null);
    soundEffects.playTap();
  };

  const handleLockPress = () => {
    soundEffects.playTap();
    if (!configured || !user) {
      router.push("/admin/login");
      return;
    }
    setPinModalOpen(true);
  };

  const custodyCombined =
    Number(summary.today_custodies_total) +
    Number(summary.today_cash_received_total);

  return (
    <main className="father-mode mx-auto flex min-h-screen w-full max-w-md flex-col bg-[#F2EFE9]">
      {/* Deep Emerald Editorial Masthead */}
      <section className="masthead-emerald relative px-5 pb-16 pt-5 text-white">
        {/* Top utility row */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                soundEffects.playTap();
                voiceSpeaker.speak(buildHomeSummarySpeech());
              }}
              aria-label="اقرأ ملخص اليوم"
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-white backdrop-blur-md ring-1 ring-white/20 transition active:scale-95"
            >
              <Volume2 size={24} strokeWidth={2.4} />
            </button>
            <ConnectionStatusDot />
          </div>

          <button
            type="button"
            onClick={handleLockPress}
            aria-label="الإدارة"
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-white/80 backdrop-blur-md ring-1 ring-white/15 transition hover:bg-white/20 hover:text-white active:scale-95"
          >
            <Lock size={21} strokeWidth={2.3} />
          </button>
        </header>

        {/* Hero Today's Cash Readout */}
        <div className="mt-7 flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1 text-xs font-bold text-emerald-100 ring-1 ring-white/15">
            <Wallet size={14} strokeWidth={2.4} />
            <span>النهاردة</span>
          </div>
          <div className="mt-3 flex items-baseline justify-center gap-2">
            <NumeralText
              value={custodyCombined}
              currency
              className="text-6xl font-black leading-none tracking-tight text-white drop-shadow-sm"
            />
          </div>

          {summary.off_schedule_count > 0 && (
            <Link
              href="/view/custody"
              onClick={() => soundEffects.playTap()}
              className="animate-off-schedule mt-4 inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-black text-white shadow-lg"
            >
              <ClockAlert size={16} strokeWidth={2.6} />
              <NumeralText value={summary.off_schedule_count} />
            </Link>
          )}
        </div>
      </section>

      {/* Overlapping Crisp Alabaster Sheet */}
      <section className="sheet-surface relative z-10 -mt-9 flex flex-1 flex-col justify-between rounded-t-[36px] px-4 pb-7 pt-6">
        <div>
          {/* One-time helper prompt if son hasn't logged in yet */}
          {!authLoading && !user && (
            <Link
              href="/admin/login"
              className="mb-4 flex items-center justify-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-extrabold text-emerald-900 ring-1 ring-emerald-200"
            >
              <Lock size={16} />
              <span>تسجيل الدخول مرة واحدة للإدارة</span>
            </Link>
          )}

          {/* 2×2 Bento Tile Grid */}
          <div className="grid grid-cols-2 gap-3.5">
            <CategoryTile
              href="/view/custody"
              icon={CATEGORY_THEMES.custody.icon}
              color={CATEGORY_THEMES.custody.color}
              bgTint={CATEGORY_THEMES.custody.bgTint}
              label="العهد"
              value={custodyCombined}
              offScheduleCount={summary.off_schedule_count}
            />

            <CategoryTile
              href="/view/trips"
              icon={CATEGORY_THEMES.trips.icon}
              color={CATEGORY_THEMES.trips.color}
              bgTint={CATEGORY_THEMES.trips.bgTint}
              label="النقلات"
              value={summary.today_trips_cash_total}
            />

            <CategoryTile
              href="/view/suppliers"
              icon={CATEGORY_THEMES.suppliers.icon}
              color={CATEGORY_THEMES.suppliers.color}
              bgTint={CATEGORY_THEMES.suppliers.bgTint}
              label="الموردين"
              pills={
                <div className="flex w-full flex-col gap-1.5">
                  <div className="flex w-full items-center justify-between rounded-xl bg-emerald-50 px-2.5 py-1 text-emerald-700 ring-1 ring-emerald-100">
                    <ArrowDownLeft size={16} strokeWidth={2.7} />
                    <NumeralText
                      value={summary.suppliers_total_receivable}
                      currency
                      className="text-sm font-black"
                    />
                  </div>
                  <div className="flex w-full items-center justify-between rounded-xl bg-red-50 px-2.5 py-1 text-red-700 ring-1 ring-red-100">
                    <ArrowUpRight size={16} strokeWidth={2.7} />
                    <NumeralText
                      value={summary.suppliers_total_payable}
                      currency
                      className="text-sm font-black"
                    />
                  </div>
                </div>
              }
            />

            <CategoryTile
              href="/view/loans"
              icon={CATEGORY_THEMES.loans.icon}
              color={CATEGORY_THEMES.loans.color}
              bgTint={CATEGORY_THEMES.loans.bgTint}
              label="السلفات"
              value={summary.open_loans_remaining_total}
              count={summary.open_loans_count}
            />
          </div>

          {/* Secondary Action Strip: Daily Log + Instant Camera */}
          <div className="mt-3.5 grid grid-cols-2 gap-3.5">
            <Link
              href="/view/daily"
              onClick={() => soundEffects.playTap()}
              className="bento-tile flex h-[68px] items-center justify-center gap-3 px-4 transition hover:bg-white active:scale-[0.97]"
              style={{ color: CATEGORY_THEMES.daily.color }}
            >
              <span
                className="flex h-11 w-11 items-center justify-center rounded-xl"
                style={{ backgroundColor: CATEGORY_THEMES.daily.bgTint }}
              >
                <CATEGORY_THEMES.daily.icon size={26} strokeWidth={2.4} />
              </span>
              <NumeralText
                value={summary.today_daily_net}
                currency
                className="text-lg font-black text-slate-900"
              />
            </Link>

            <QuickCameraButton
              onSaved={(handoverId) => {
                setLastSaved({
                  table: "handovers",
                  recordId: handoverId,
                  voiceLogId: "",
                });
                setUndoVisible(true);
              }}
            />
          </div>
        </div>

        {/* Sculptural Voice Stage */}
        <div className="mt-7 flex flex-col items-center justify-center">
          <div className="flex h-[142px] w-[142px] items-center justify-center rounded-full bg-[#F2EFE9] ring-1 ring-slate-200/80">
            <GiantMicButton
              isRecording={isRecording}
              isProcessing={isProcessing}
              audioLevel={audioLevel}
              onPress={handleMicPress}
            />
          </div>
          <span className="mt-3 h-5 text-xs font-extrabold tracking-wide text-slate-400">
            {isRecording
              ? "دوس عشان تخلص..."
              : isProcessing
                ? "بفهم كلامك..."
                : pendingDraft
                  ? "كمّل كلامك..."
                  : "دوس واتكلم"}
          </span>
        </div>
      </section>

      {/* Modals & Undo */}
      <PhotoPickModal
        open={photoPickOpen}
        candidates={photoCandidates}
        onPick={handlePhotoPicked}
        onCancel={() => {
          setPhotoPickOpen(false);
          setPhotoCandidates([]);
        }}
      />

      <SpokenConfirmModal
        open={confirmOpen}
        result={parseResult}
        matchedAvatar={selectedPerson?.avatar_url}
        matchedName={
          selectedPerson?.name ||
          (parseResult?.data?.driver_name as string) ||
          (parseResult?.data?.supplier_name as string) ||
          (parseResult?.data?.person_name as string) ||
          (parseResult?.data?.source_name as string) ||
          null
        }
        saving={saving}
        onConfirm={() => void handleConfirmSave()}
        onRetry={handleRetry}
      />

      <UndoToast
        visible={undoVisible}
        durationMs={10000}
        onUndo={() => void handleUndo()}
        onExpire={() => setUndoVisible(false)}
      />

      <PinPadModal
        open={pinModalOpen}
        onSuccess={() => {
          setPinModalOpen(false);
          router.push("/admin");
        }}
        onCancel={() => setPinModalOpen(false)}
      />
    </main>
  );
}
