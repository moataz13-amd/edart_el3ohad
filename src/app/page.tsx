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
  Mic,
  LayoutDashboard,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { getSupabaseClient } from "@/lib/supabase/client";
import type {
  CashReceipt,
  DailyLog,
  DashboardSummaryView,
  Handover,
  LoanBalanceView,
  PersonCandidate,
  SupplierLedgerEntry,
  Trip,
  VoiceParseResult,
} from "@/lib/types/database";
import { CashFlowBarChart } from "@/components/shared/CashFlowBarChart";
import { useCashFlow7Days } from "@/lib/hooks/useCashFlow7Days";
import { CATEGORY_THEMES } from "@/lib/constants/theme";
import { CategoryTile } from "@/components/father/CategoryTile";
import { GiantMicButton } from "@/components/father/GiantMicButton";
import { QuickCameraButton } from "@/components/father/QuickCameraButton";
import { SpokenConfirmModal } from "@/components/father/SpokenConfirmModal";
import { PhotoPickModal } from "@/components/father/PhotoPickModal";
import { UndoToast } from "@/components/father/UndoToast";
import { VisualEntryCard } from "@/components/father/VisualEntryCard";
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

interface RecentFeedItem {
  id: string;
  direction: "in" | "out" | null;
  amount: number | null;
  dateISO: string;
  createdAt: string;
  personName: string | null;
  avatarPath?: string | null;
  isOffSchedule?: boolean;
  accentColor: string;
  speakText: string;
  href: string;
}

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
  const [recentItems, setRecentItems] = useState<RecentFeedItem[]>([]);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const cashFlowPoints = useCashFlow7Days(user?.id, dataVersion);

  // Voice recording pipeline states
  const recorderRef = useRef<VoiceRecorder | null>(null);
  const isStartingRef = useRef(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [pendingDraft, setPendingDraft] = useState<Record<
    string,
    unknown
  > | null>(null);

  useEffect(() => {
    if (!isRecording) {
      setRecordingSec(0);
      return;
    }
    const id = setInterval(() => setRecordingSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isRecording]);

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
      setRecentItems([]);
      return;
    }

    const [sumRes, recRes, tripRes, supRes, loanRes, dailyRes, handRes] =
      await Promise.all([
        supabase.from("v_dashboard_summary").select("*").maybeSingle(),
        supabase
          .from("cash_receipts")
          .select("*")
          .eq("is_deleted", false)
          .order("created_at", { ascending: false })
          .limit(3),
        supabase
          .from("trips")
          .select("*, driver:contacts(id, full_name, avatar_url, phone)")
          .eq("is_deleted", false)
          .order("created_at", { ascending: false })
          .limit(3),
        supabase
          .from("supplier_ledger")
          .select("*, supplier:suppliers(id, name, avatar_url, phone)")
          .eq("is_deleted", false)
          .order("created_at", { ascending: false })
          .limit(3),
        supabase
          .from("v_loan_balances")
          .select("*")
          .eq("is_deleted", false)
          .order("created_at", { ascending: false })
          .limit(2),
        supabase
          .from("daily_logs")
          .select("*, contact:contacts(id, full_name, avatar_url, phone)")
          .eq("is_deleted", false)
          .order("created_at", { ascending: false })
          .limit(2),
        supabase
          .from("handovers")
          .select("*")
          .eq("is_deleted", false)
          .order("created_at", { ascending: false })
          .limit(2),
      ]);

    if (!sumRes.error && sumRes.data) {
      setSummary(sumRes.data as DashboardSummaryView);
    }

    const feed: RecentFeedItem[] = [];
    for (const r of (recRes.data ?? []) as CashReceipt[]) {
      feed.push({
        id: `r-${r.id}`,
        direction: "in",
        amount: Number(r.amount),
        dateISO: r.received_date,
        createdAt: r.created_at,
        personName: r.source_name || (r.type === "custody" ? "عهدة" : "مقبوضات"),
        isOffSchedule: r.is_off_schedule,
        accentColor: "#059669",
        speakText: `${r.type === "custody" ? "عهدة" : "فلوس وصلت"} بقيمة ${r.amount} جنيه${
          r.source_name ? ` من ${r.source_name}` : ""
        }${r.is_off_schedule ? "، وصلت في غير معادها" : ""}`,
        href: "/view/custody",
      });
    }
    for (const t of (tripRes.data ?? []) as Trip[]) {
      feed.push({
        id: `t-${t.id}`,
        direction: "in",
        amount: Number(t.cash_amount),
        dateISO: t.trip_date,
        createdAt: t.created_at,
        personName: t.driver?.full_name || `نقلة ${t.trip_type}`,
        avatarPath: t.driver?.avatar_url,
        accentColor: "#EA580C",
        speakText: `نقلة ${t.trip_type}${
          t.driver?.full_name ? ` مع السواق ${t.driver.full_name}` : ""
        }، نقدي ${t.cash_amount} جنيه`,
        href: "/view/trips",
      });
    }
    for (const s of (supRes.data ?? []) as SupplierLedgerEntry[]) {
      feed.push({
        id: `s-${s.id}`,
        direction: s.direction === "receivable" ? "in" : "out",
        amount: Number(s.amount),
        dateISO: s.tx_date,
        createdAt: s.created_at,
        personName: s.supplier?.name || "مورد",
        avatarPath: s.supplier?.avatar_url,
        accentColor: "#2563EB",
        speakText: `${s.direction === "receivable" ? "لينا عند" : "علينا لـ"} ${
          s.supplier?.name || "المورد"
        } ${s.amount} جنيه`,
        href: s.supplier_id
          ? `/view/suppliers/${s.supplier_id}`
          : "/view/suppliers",
      });
    }
    for (const l of (loanRes.data ?? []) as LoanBalanceView[]) {
      feed.push({
        id: `l-${l.id}`,
        direction: l.direction === "taken" ? "in" : "out",
        amount: Number(l.remaining_amount),
        dateISO: l.loan_date,
        createdAt: l.created_at,
        personName: l.contact_name || l.notes || "سلفة",
        avatarPath: l.contact_avatar_url,
        accentColor: "#7C3AED",
        speakText: `${l.direction === "given" ? "سلفة لـ" : "سلفة من"} ${
          l.contact_name || l.notes || "شخص"
        } المتبقي ${l.remaining_amount} جنيه`,
        href: "/view/loans",
      });
    }
    for (const d of (dailyRes.data ?? []) as DailyLog[]) {
      feed.push({
        id: `d-${d.id}`,
        direction: d.direction,
        amount: Number(d.amount),
        dateISO: d.log_date,
        createdAt: d.created_at,
        personName: d.contact?.full_name || d.title,
        avatarPath: d.contact?.avatar_url,
        accentColor: "#0284C7",
        speakText: `${d.title} ${d.amount} جنيه`,
        href: "/view/daily",
      });
    }
    for (const h of (handRes.data ?? []) as Handover[]) {
      feed.push({
        id: `h-${h.id}`,
        direction: null,
        amount: h.amount !== null ? Number(h.amount) : null,
        dateISO: h.handover_date,
        createdAt: h.created_at,
        personName: h.received_by || h.delivered_by || "تسليم",
        accentColor: "#0D9488",
        speakText: h.description,
        href: "/view/handovers",
      });
    }
    setRecentItems(
      feed
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6)
    );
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
    if (isStartingRef.current || recorderRef.current) return;
    if (!session?.access_token) {
      soundEffects.playError();
      voiceSpeaker.speak("لازم تسجيل الدخول الأول من أيقونة القفل فوق");
      return;
    }

    isStartingRef.current = true;
    voiceSpeaker.stop();
    try {
      soundEffects.playStartRecord();
      await new Promise((r) => setTimeout(r, 220));

      const recorder = new VoiceRecorder();
      await recorder.start((level) => setAudioLevel(level));
      recorderRef.current = recorder;
      setIsRecording(true);
    } catch (err) {
      console.error("Mic error:", err);
      soundEffects.playError();
      voiceSpeaker.speak("افتح إذن الميكروفون عشان أسمعك");
      setIsRecording(false);
    } finally {
      isStartingRef.current = false;
    }
  }, [session?.access_token]);

  const stopAndParseRecording = useCallback(async () => {
    const recorder = recorderRef.current;
    if (!recorder || !session?.access_token) return;

    setIsRecording(false);
    setAudioLevel(0);
    setIsProcessing(true);

    try {
      const recorded = await recorder.stop();
      recorderRef.current = null;
      soundEffects.playStopRecord();

      if (recorded.durationMs < 400 || recorded.blob.size < 400) {
        soundEffects.playError();
        voiceSpeaker.speak("ملحقتش أسمعك، دوس تاني واتكلم");
        return;
      }

      if (recorded.peakLevel < 0.008) {
        soundEffects.playError();
        voiceSpeaker.speak(
          "مسمعتش صوت خالص، قرّب من الميكروفون واتكلم بصوت أوضح"
        );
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

  const micStatusLabel = isRecording
    ? `بيسجّل... ${Math.floor(recordingSec / 60)}:${String(recordingSec % 60).padStart(2, "0")} — دوس لما تخلص`
    : isProcessing
      ? "بفهم كلامك..."
      : pendingDraft
        ? "كمّل كلامك..."
        : "دوس واتكلم";

  const todayFormatted = new Intl.DateTimeFormat("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  return (
    <main className="father-mode min-h-screen bg-[#F2EFE9]">
      {/* Desktop Top Dashboard Bar (hidden on mobile) */}
      <header className="sticky top-0 z-20 hidden border-b border-slate-200/80 bg-white/85 backdrop-blur-md lg:block">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between px-8 py-4">
          <div className="flex items-center gap-3.5">
            <div className="masthead-emerald flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-sm">
              <Wallet size={22} strokeWidth={2.3} />
            </div>
            <div>
              <h1 className="text-lg font-black text-slate-900">
                إدارة العهد والعمليات
              </h1>
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <ConnectionStatusDot />
                <span>{todayFormatted}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                soundEffects.playTap();
                voiceSpeaker.speak(buildHomeSummarySpeech());
              }}
              className="inline-flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-2.5 text-sm font-extrabold text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-100 active:scale-95"
            >
              <Volume2 size={20} strokeWidth={2.4} />
              اقرأ ملخص اليوم
            </button>

            <button
              type="button"
              onClick={handleLockPress}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#0B3B2E] px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#0F4C3A] active:scale-95"
            >
              <LayoutDashboard size={18} />
              لوحة الإدارة
              <Lock size={14} className="opacity-75" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Deep Emerald Masthead (hidden on desktop) */}
      <section className="masthead-emerald relative mx-auto max-w-md px-5 pb-16 pt-5 text-white lg:hidden">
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

      {/* Main Content Layout: Mobile Pocket Sheet vs Desktop Full Dashboard Grid */}
      <div className="mx-auto max-w-md lg:max-w-[1400px] lg:px-8 lg:py-8">
        <div className="lg:grid lg:grid-cols-[1fr_360px] lg:items-start lg:gap-7">
          {/* Primary Dashboard Column */}
          <section className="sheet-surface relative z-10 -mt-9 rounded-t-[36px] px-4 pb-7 pt-6 lg:mt-0 lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none">
            {!authLoading && !user && (
              <Link
                href="/admin/login"
                className="mb-4 flex items-center justify-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-extrabold text-emerald-900 ring-1 ring-emerald-200"
              >
                <Lock size={16} />
                <span>تسجيل الدخول مرة واحدة للإدارة</span>
              </Link>
            )}

            {/* Desktop Hero Summary Banner */}
            <div className="masthead-emerald mb-6 hidden items-center justify-between gap-6 rounded-[28px] p-7 text-white shadow-lg lg:flex">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-emerald-100 ring-1 ring-white/15">
                  <Wallet size={14} strokeWidth={2.4} />
                  إجمالي العهد والمقبوضات اليوم
                </span>
                <div className="mt-3 flex items-baseline gap-2.5">
                  <NumeralText
                    value={custodyCombined}
                    currency
                    className="text-6xl font-black leading-none tracking-tight text-white"
                  />
                  <span className="text-lg font-bold text-emerald-200">جنيه</span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {summary.off_schedule_count > 0 && (
                  <Link
                    href="/view/custody"
                    className="animate-off-schedule flex items-center gap-2 rounded-2xl bg-amber-500 px-4 py-3 text-white shadow-lg"
                  >
                    <ClockAlert size={22} strokeWidth={2.6} />
                    <div className="text-right">
                      <div className="text-[11px] font-bold text-amber-100">
                        في غير معادها
                      </div>
                      <div className="text-lg font-black leading-none">
                        <NumeralText value={summary.off_schedule_count} />
                      </div>
                    </div>
                  </Link>
                )}

                <div className="rounded-2xl bg-white/12 px-5 py-3 text-right ring-1 ring-white/15">
                  <div className="text-[11px] font-bold text-emerald-100">
                    صافي اليومية
                  </div>
                  <NumeralText
                    value={summary.today_daily_net}
                    currency
                    showUnit
                    className="mt-0.5 block text-2xl font-black text-white"
                  />
                </div>
              </div>
            </div>

            {/* 2×2 Mobile / 4-col Desktop Bento KPI Grid */}
            <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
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

            {/* Desktop 7-Day Cash Flow Chart */}
            <div className="mt-6 hidden lg:block">
              <CashFlowBarChart points={cashFlowPoints} />
            </div>

            {/* Desktop Recent Activity Feed */}
            <div className="mt-6 hidden lg:block">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-black text-slate-800">
                  آخر الحركات المسجلة
                </h2>
                <Link
                  href="/view/custody"
                  className="text-xs font-extrabold text-emerald-700 hover:underline"
                >
                  عرض الكل
                </Link>
              </div>
              {recentItems.length === 0 ? (
                <div className="admin-card p-10 text-center text-sm font-bold text-slate-400">
                  ابدأ بتسجيل أول حركة بالصوت من لوحة الميكروفون.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3.5">
                  {recentItems.map((item) => (
                    <VisualEntryCard
                      key={item.id}
                      direction={item.direction}
                      amount={item.amount}
                      dateISO={item.dateISO}
                      personName={item.personName}
                      avatarPath={item.avatarPath}
                      isOffSchedule={item.isOffSchedule}
                      accentColor={item.accentColor}
                      speakText={item.speakText}
                      href={item.href}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Mobile Mic Dock (hidden on desktop) */}
            <div className="mt-7 flex flex-col items-center justify-center lg:hidden">
              <div className="flex h-[142px] w-[142px] items-center justify-center rounded-full bg-[#F2EFE9] ring-1 ring-slate-200/80">
                <GiantMicButton
                  isRecording={isRecording}
                  isProcessing={isProcessing}
                  audioLevel={audioLevel}
                  onPress={handleMicPress}
                />
              </div>
              <span
                className={`mt-3 h-5 text-xs font-extrabold tracking-wide ${
                  isRecording ? "text-red-600" : "text-slate-400"
                }`}
              >
                {micStatusLabel}
              </span>
            </div>
          </section>

          {/* Desktop Dedicated Voice Command Studio Panel */}
          <aside className="sticky top-[96px] hidden flex-col gap-5 lg:flex">
            <div className="admin-card flex flex-col items-center overflow-hidden p-0">
              <div className="flex w-full items-center justify-between border-b border-slate-100 px-5 py-4">
                <div className="flex items-center gap-2 text-slate-800">
                  <Mic size={18} className="text-emerald-600" />
                  <h2 className="text-sm font-black">المساعد الصوتي</h2>
                </div>
                <ConnectionStatusDot />
              </div>

              <div className="flex w-full flex-col items-center px-6 py-8">
                <div className="flex h-[160px] w-[160px] items-center justify-center rounded-full bg-[#F2EFE9] ring-1 ring-slate-200/80">
                  <GiantMicButton
                    isRecording={isRecording}
                    isProcessing={isProcessing}
                    audioLevel={audioLevel}
                    onPress={handleMicPress}
                  />
                </div>
                <span
                  className={`mt-4 text-sm font-extrabold ${
                    isRecording ? "text-red-600" : "text-slate-600"
                  }`}
                >
                  {micStatusLabel}
                </span>

                <div className="mt-6 w-full space-y-2 border-t border-slate-100 pt-5">
                  <p className="text-[11px] font-bold text-slate-400">
                    أمثلة للكلام بالمصري:
                  </p>
                  <div className="rounded-xl bg-[#FAF9F7] px-3 py-2 text-xs font-semibold text-slate-600 ring-1 ring-slate-200/60">
                    «وصلتني عهدة 5000 من المكتب»
                  </div>
                  <div className="rounded-xl bg-[#FAF9F7] px-3 py-2 text-xs font-semibold text-slate-600 ring-1 ring-slate-200/60">
                    «نقلة رمل مع محمد سيد بـ 650»
                  </div>
                  <div className="rounded-xl bg-[#FAF9F7] px-3 py-2 text-xs font-semibold text-slate-600 ring-1 ring-slate-200/60">
                    «عليا للمورد شركة النور 3500»
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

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
