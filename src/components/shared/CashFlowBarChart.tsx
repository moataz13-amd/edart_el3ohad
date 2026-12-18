"use client";

import React, { useState } from "react";
import { NumeralText } from "@/components/shared/NumeralText";
import { useApp } from "@/components/providers/AppProvider";
import { toEasternDigits } from "@/lib/utils/formatCurrency";

export interface DayFlowPoint {
  dateISO: string;
  label: string;
  inAmount: number;
  outAmount: number;
}

interface CashFlowBarChartProps {
  points: DayFlowPoint[];
  title?: string;
}

export function CashFlowBarChart({
  points,
  title = "حركة آخر 7 أيام",
}: CashFlowBarChartProps) {
  const { numeralSystem } = useApp();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxVal = Math.max(
    1,
    ...points.map((p) => Math.max(p.inAmount, p.outAmount))
  );
  const totalIn = points.reduce((s, p) => s + p.inAmount, 0);
  const totalOut = points.reduce((s, p) => s + p.outAmount, 0);

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="admin-card p-5">
      {/* Header + Legend */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900">{title}</h3>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-400">
            {activePoint ? (
              <span>
                {activePoint.label}: داخل{" "}
                <strong className="text-emerald-700">
                  <NumeralText value={activePoint.inAmount} currency showUnit />
                </strong>{" "}
                • خارج{" "}
                <strong className="text-red-600">
                  <NumeralText value={activePoint.outAmount} currency showUnit />
                </strong>
              </span>
            ) : (
              "مرّر الماوس على أي يوم لعرض التفاصيل"
            )}
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 text-emerald-700">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            داخل:{" "}
            <NumeralText value={totalIn} currency />
          </span>
          <span className="inline-flex items-center gap-1.5 text-red-600">
            <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
            خارج:{" "}
            <NumeralText value={totalOut} currency />
          </span>
        </div>
      </div>

      {/* Bars */}
      <div className="relative flex h-[156px] items-end justify-between gap-2 pt-4">
        {/* Subtle horizontal baseline guides */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-4 bottom-7 flex flex-col justify-between"
        >
          <span className="border-t border-dashed border-slate-100" />
          <span className="border-t border-dashed border-slate-100" />
          <span className="border-t border-slate-200/80" />
        </div>

        {points.map((pt, idx) => {
          const inPct = Math.max(pt.inAmount > 0 ? 8 : 2, (pt.inAmount / maxVal) * 100);
          const outPct = Math.max(pt.outAmount > 0 ? 8 : 2, (pt.outAmount / maxVal) * 100);
          const isHovered = hoveredIdx === idx;
          const displayLabel =
            numeralSystem === "eastern" ? toEasternDigits(pt.label) : pt.label;

          return (
            <div
              key={pt.dateISO}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`relative z-10 flex h-full flex-1 flex-col items-center justify-end gap-2 rounded-2xl px-1 py-1 transition ${
                isHovered ? "bg-slate-50/90" : ""
              }`}
            >
              <div className="flex h-[112px] w-full items-end justify-center gap-1.5">
                <div
                  className={`w-3 max-w-[14px] rounded-t-lg transition-all duration-300 sm:w-4 ${
                    pt.inAmount > 0
                      ? isHovered
                        ? "bg-emerald-600 shadow-sm"
                        : "bg-emerald-500/90"
                      : "bg-slate-100"
                  }`}
                  style={{ height: `${inPct}%` }}
                  title={`داخل: ${pt.inAmount}`}
                />
                <div
                  className={`w-3 max-w-[14px] rounded-t-lg transition-all duration-300 sm:w-4 ${
                    pt.outAmount > 0
                      ? isHovered
                        ? "bg-red-500 shadow-sm"
                        : "bg-red-400/90"
                      : "bg-slate-100"
                  }`}
                  style={{ height: `${outPct}%` }}
                  title={`خارج: ${pt.outAmount}`}
                />
              </div>
              <span
                className={`truncate text-[10px] font-bold sm:text-[11px] ${
                  isHovered ? "text-slate-900" : "text-slate-400"
                }`}
              >
                {displayLabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
