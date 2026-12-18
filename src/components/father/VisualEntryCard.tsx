"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ClockAlert,
  ChevronLeft,
} from "lucide-react";
import { NumeralText } from "@/components/shared/NumeralText";
import { SpeakerButton } from "@/components/shared/SpeakerButton";
import { PersonAvatar } from "@/components/shared/PersonAvatar";
import { getSignedStorageUrl } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/AppProvider";
import { formatShortDate } from "@/lib/utils/formatCurrency";

interface VisualEntryCardProps {
  direction?: "in" | "out" | null;
  amount: number | null;
  dateISO?: string | null;
  isOffSchedule?: boolean;
  avatarPath?: string | null;
  personName?: string | null;
  accentColor: string;
  speakText: string;
  receiptPath?: string | null;
  href?: string;
}

export function VisualEntryCard({
  direction = null,
  amount,
  dateISO,
  isOffSchedule = false,
  avatarPath,
  personName,
  accentColor,
  speakText,
  receiptPath,
  href,
}: VisualEntryCardProps) {
  const { numeralSystem } = useApp();
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!receiptPath) {
      setReceiptUrl(null);
      return;
    }
    void getSignedStorageUrl("receipts", receiptPath).then((url) => {
      if (active) setReceiptUrl(url);
    });
    return () => {
      active = false;
    };
  }, [receiptPath]);

  const railColor =
    isOffSchedule
      ? "#D97706"
      : direction === "in"
        ? "#059669"
        : direction === "out"
          ? "#DC2626"
          : accentColor;

  const content = (
    <div
      className={`relative flex items-center justify-between gap-3 overflow-hidden rounded-[26px] border border-slate-200/75 bg-[#FAF9F7] p-4 pr-5 shadow-[0_6px_18px_-14px_rgba(15,23,42,0.14)] transition duration-150 ${
        href
          ? "cursor-pointer hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_14px_26px_-14px_rgba(15,23,42,0.2)] active:scale-[0.98]"
          : ""
      }`}
    >
      {/* Colored semantic side rail (RTL start) */}
      <span
        aria-hidden="true"
        className="absolute inset-y-3 right-0 w-1.5 rounded-l-full"
        style={{ backgroundColor: railColor }}
      />

      <div className="flex min-w-0 items-center gap-3.5">
        {avatarPath || personName ? (
          <PersonAvatar
            path={avatarPath}
            name={personName}
            size={58}
            accentColor={accentColor}
          />
        ) : direction === "in" ? (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70">
            <ArrowDownLeft size={30} strokeWidth={2.5} />
          </div>
        ) : direction === "out" ? (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600 ring-1 ring-red-200/70">
            <ArrowUpRight size={30} strokeWidth={2.5} />
          </div>
        ) : receiptUrl ? (
          <a
            href={receiptUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-slate-200 shadow-sm"
          >
            <img
              src={receiptUrl}
              alt="إيصال"
              className="h-full w-full object-cover"
            />
          </a>
        ) : null}

        <div className="flex min-w-0 flex-col">
          {personName && (
            <span className="truncate text-xs font-extrabold text-slate-500">
              {personName}
            </span>
          )}
          <div className="flex items-center gap-2">
            {direction && (avatarPath || personName) && (
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                  direction === "in"
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-red-100 text-red-700"
                }`}
              >
                {direction === "in" ? (
                  <ArrowDownLeft size={16} strokeWidth={2.8} />
                ) : (
                  <ArrowUpRight size={16} strokeWidth={2.8} />
                )}
              </span>
            )}
            {amount !== null ? (
              <NumeralText
                value={amount}
                currency
                className="text-[1.9rem] font-black leading-tight tracking-tight text-slate-900"
              />
            ) : (
              <span className="text-lg font-bold text-slate-400">—</span>
            )}
          </div>

          {(isOffSchedule || dateISO) && (
            <div className="mt-1 flex items-center gap-2">
              {isOffSchedule && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-amber-700">
                  <ClockAlert size={13} strokeWidth={2.6} />
                </span>
              )}
              {dateISO && (
                <span className="text-xs font-bold text-slate-400">
                  {formatShortDate(dateISO, numeralSystem)}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {receiptUrl && (avatarPath || personName) && (
          <a
            href={receiptUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200"
          >
            <img
              src={receiptUrl}
              alt="إيصال"
              className="h-full w-full object-cover"
            />
          </a>
        )}
        <SpeakerButton text={speakText} size="md" color={railColor} />
        {href && (
          <span className="flex h-10 w-6 items-center justify-center text-slate-300">
            <ChevronLeft size={22} strokeWidth={2.6} />
          </span>
        )}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block">
        {content}
      </Link>
    );
  }
  return content;
}
