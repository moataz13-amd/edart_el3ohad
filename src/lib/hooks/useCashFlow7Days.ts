"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { toLocalISODate } from "@/lib/utils/formatCurrency";
import type { DayFlowPoint } from "@/components/shared/CashFlowBarChart";

export function useCashFlow7Days(userId: string | undefined, dataVersion: number) {
  const [points, setPoints] = useState<DayFlowPoint[]>([]);

  const load = useCallback(async () => {
    const days: DayFlowPoint[] = [];
    const byDate = new Map<string, DayFlowPoint>();
    const dayNames = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = toLocalISODate(d);
      const pt: DayFlowPoint = {
        dateISO: iso,
        label: i === 0 ? "النهاردة" : dayNames[d.getDay()] ?? iso.slice(5),
        inAmount: 0,
        outAmount: 0,
      };
      days.push(pt);
      byDate.set(iso, pt);
    }

    const supabase = getSupabaseClient();
    if (!supabase || !userId) {
      setPoints(days);
      return;
    }

    const sinceISO = days[0].dateISO;
    const [receiptsRes, tripsRes, dailyRes] = await Promise.all([
      supabase
        .from("cash_receipts")
        .select("received_date, amount")
        .eq("is_deleted", false)
        .gte("received_date", sinceISO),
      supabase
        .from("trips")
        .select("trip_date, cash_amount")
        .eq("is_deleted", false)
        .gte("trip_date", sinceISO),
      supabase
        .from("daily_logs")
        .select("log_date, direction, amount")
        .eq("is_deleted", false)
        .gte("log_date", sinceISO),
    ]);

    for (const r of (receiptsRes.data ?? []) as Array<{ received_date: string; amount: number }>) {
      const pt = byDate.get(r.received_date);
      if (pt) pt.inAmount += Number(r.amount ?? 0);
    }
    for (const t of (tripsRes.data ?? []) as Array<{ trip_date: string; cash_amount: number }>) {
      const pt = byDate.get(t.trip_date);
      if (pt) pt.inAmount += Number(t.cash_amount ?? 0);
    }
    for (const d of (dailyRes.data ?? []) as Array<{
      log_date: string;
      direction: "in" | "out";
      amount: number;
    }>) {
      const pt = byDate.get(d.log_date);
      if (!pt) continue;
      if (d.direction === "in") pt.inAmount += Number(d.amount ?? 0);
      else pt.outAmount += Number(d.amount ?? 0);
    }

    setPoints(days);
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  return points;
}
