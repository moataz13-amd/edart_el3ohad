"use client";

import React from "react";
import {
  Check,
  RotateCcw,
  ArrowDownLeft,
  ArrowUpRight,
  ClockAlert,
} from "lucide-react";
import type { VoiceParseResult } from "@/lib/types/database";
import { CATEGORY_THEMES } from "@/lib/constants/theme";
import { NumeralText } from "@/components/shared/NumeralText";
import { SpeakerButton } from "@/components/shared/SpeakerButton";
import { PersonAvatar } from "@/components/shared/PersonAvatar";

interface SpokenConfirmModalProps {
  open: boolean;
  result: VoiceParseResult | null;
  matchedAvatar?: string | null;
  matchedName?: string | null;
  saving?: boolean;
  onConfirm: () => void;
  onRetry: () => void;
}

function getCategoryFromIntent(intent: VoiceParseResult["intent"]) {
  switch (intent) {
    case "cash_receipt":
      return CATEGORY_THEMES.custody;
    case "trip":
      return CATEGORY_THEMES.trips;
    case "supplier_ledger":
      return CATEGORY_THEMES.suppliers;
    case "loan":
      return CATEGORY_THEMES.loans;
    case "daily_log":
      return CATEGORY_THEMES.daily;
    case "handover":
      return CATEGORY_THEMES.handovers;
    default:
      return CATEGORY_THEMES.custody;
  }
}

function getDirection(result: VoiceParseResult): "in" | "out" | null {
  const d = result.data ?? {};
  switch (result.intent) {
    case "cash_receipt":
      return "in";
    case "trip":
      return "in";
    case "supplier_ledger":
      return d.direction === "receivable" ? "in" : "out";
    case "loan":
      return d.direction === "taken" ? "in" : "out";
    case "daily_log":
      return d.direction === "in" ? "in" : "out";
    default:
      return null;
  }
}

function getAmount(result: VoiceParseResult): number | null {
  const d = result.data ?? {};
  const raw = d.amount ?? d.cash_amount;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function SpokenConfirmModal({
  open,
  result,
  matchedAvatar,
  matchedName,
  saving = false,
  onConfirm,
  onRetry,
}: SpokenConfirmModalProps) {
  if (!open || !result) return null;

  const isUnknown = result.intent === "unknown";
  const category = getCategoryFromIntent(result.intent);
  const CategoryIcon = category.icon;
  const direction = getDirection(result);
  const amount = getAmount(result);
  const isOffSchedule = Boolean(
    result.intent === "cash_receipt" &&
      (result.data.manual_off_schedule === true ||
        (result.data.expected_date &&
          result.data.received_date &&
          result.data.expected_date !== result.data.received_date))
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-4 backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
    >
      <div className="father-mode w-full max-w-md rounded-[32px] bg-white p-6 shadow-2xl">
        {/* Top Row: Category Icon + Optional Off-Schedule Badge + Replay Speaker */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-2xl"
              style={{
                backgroundColor: isUnknown ? "#F1F5F9" : category.bgTint,
                color: isUnknown ? "#64748B" : category.color,
              }}
            >
              <CategoryIcon size={36} strokeWidth={2.3} />
            </div>
            {isOffSchedule && (
              <div className="animate-off-schedule flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFFBEB] text-[#D97706]">
                <ClockAlert size={28} strokeWidth={2.4} />
              </div>
            )}
          </div>

          <SpeakerButton
            text={result.confirmation_speech}
            audioBase64={result.audio_base64}
            size="lg"
            color={category.color}
            label="إعادة القراءة"
          />
        </div>

        {/* Center Visual Summary: Photo + Huge Amount + Direction Arrow */}
        <div className="my-8 flex flex-col items-center gap-4">
          {(matchedAvatar || matchedName) && (
            <div className="flex flex-col items-center gap-1.5">
              <PersonAvatar
                path={matchedAvatar}
                name={matchedName}
                size={84}
                accentColor={category.color}
              />
              {matchedName && (
                <span className="text-base font-bold text-slate-600">
                  {matchedName}
                </span>
              )}
            </div>
          )}

          {amount !== null && !isUnknown ? (
            <div className="flex items-center gap-3">
              {direction === "in" && (
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#ECFDF5] text-[#059669]">
                  <ArrowDownLeft size={36} strokeWidth={2.6} />
                </span>
              )}
              {direction === "out" && (
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FEF2F2] text-[#DC2626]">
                  <ArrowUpRight size={36} strokeWidth={2.6} />
                </span>
              )}
              <NumeralText
                value={amount}
                currency
                className="text-6xl font-black tracking-tight text-slate-900"
              />
            </div>
          ) : (
            <p className="text-center text-xl font-bold text-slate-700">
              {result.confirmation_speech}
            </p>
          )}
        </div>

        {/* Two Giant Bottom Buttons (72px tall) */}
        <div className="grid grid-cols-2 gap-4">
          <button
            type="button"
            onClick={onRetry}
            disabled={saving}
            aria-label="إلغاء وإعادة التسجيل"
            className="flex h-[76px] items-center justify-center rounded-3xl bg-[#DC2626] text-white shadow-[0_10px_24px_rgba(220,38,38,0.28)] transition active:scale-95 disabled:opacity-60"
          >
            <RotateCcw size={38} strokeWidth={2.6} />
          </button>

          {!isUnknown ? (
            <button
              type="button"
              onClick={onConfirm}
              disabled={saving}
              aria-label="حفظ"
              className="flex h-[76px] items-center justify-center rounded-3xl bg-[#059669] text-white shadow-[0_10px_24px_rgba(5,150,105,0.28)] transition active:scale-95 disabled:opacity-60"
            >
              <Check size={42} strokeWidth={3} />
            </button>
          ) : (
            <button
              type="button"
              onClick={onRetry}
              disabled={saving}
              aria-label="حاول مرة أخرى"
              className="flex h-[76px] items-center justify-center rounded-3xl bg-slate-200 text-slate-700 transition active:scale-95"
            >
              <span className="text-lg font-extrabold">تاني</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
