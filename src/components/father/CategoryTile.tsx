"use client";

import React from "react";
import Link from "next/link";
import { ClockAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { NumeralText } from "@/components/shared/NumeralText";
import { soundEffects } from "@/lib/services/soundEffects";

interface CategoryTileProps {
  href: string;
  icon: LucideIcon;
  color: string;
  bgTint: string;
  label: string;
  value?: number;
  count?: number;
  offScheduleCount?: number;
  pills?: React.ReactNode;
}

export function CategoryTile({
  href,
  icon: Icon,
  color,
  bgTint,
  label,
  value = 0,
  count,
  offScheduleCount = 0,
  pills,
}: CategoryTileProps) {
  return (
    <Link
      href={href}
      onClick={() => soundEffects.playTap()}
      className="bento-tile group relative flex min-h-[156px] flex-col justify-between overflow-hidden p-4 transition duration-200 hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_14px_30px_-14px_rgba(15,23,42,0.18)] active:scale-[0.97]"
    >
      {/* Top row: Icon badge + optional count or pulsing amber off-schedule badge */}
      <div className="flex items-start justify-between gap-2">
        <div
          className="flex h-14 w-14 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-105"
          style={{
            backgroundColor: bgTint,
            color,
            boxShadow: `inset 0 0 0 1px ${color}24`,
          }}
        >
          <Icon size={30} strokeWidth={2.4} />
        </div>

        {offScheduleCount > 0 ? (
          <span
            aria-label="فلوس وصلت في غير معادها"
            className="animate-off-schedule inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-1 text-white"
          >
            <ClockAlert size={15} strokeWidth={2.6} />
            <NumeralText value={offScheduleCount} className="text-xs font-black" />
          </span>
        ) : typeof count === "number" && count > 0 ? (
          <span
            className="rounded-full px-2.5 py-1 text-xs font-black"
            style={{ backgroundColor: bgTint, color }}
          >
            <NumeralText value={count} />
          </span>
        ) : (
          <span
            aria-hidden="true"
            className="mt-1.5 h-2.5 w-2.5 rounded-full opacity-50"
            style={{ backgroundColor: color }}
          />
        )}
      </div>

      {/* Bottom: Huge Number / Pills + subtle caption */}
      <div className="mt-4 flex w-full flex-col items-start gap-1">
        {pills ? (
          pills
        ) : (
          <NumeralText
            value={value}
            currency
            className="text-[1.95rem] font-black leading-none tracking-tight text-slate-900"
          />
        )}
        <span className="mt-0.5 text-[11px] font-bold tracking-wide text-slate-400">
          {label}
        </span>
      </div>
    </Link>
  );
}
