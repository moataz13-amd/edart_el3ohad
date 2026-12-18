"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowRight,
  ArrowDownLeft,
  ArrowUpRight,
  Handshake,
  Volume2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { getSupabaseClient } from "@/lib/supabase/client";
import { PersonAvatar } from "@/components/shared/PersonAvatar";
import { NumeralText } from "@/components/shared/NumeralText";
import { VisualEntryCard } from "@/components/father/VisualEntryCard";
import { soundEffects } from "@/lib/services/soundEffects";
import { voiceSpeaker } from "@/lib/services/voiceSpeaker";
import type {
  SupplierBalanceView,
  SupplierLedgerEntry,
} from "@/lib/types/database";

export default function FatherSupplierDetailPage() {
  const params = useParams<{ id: string }>();
  const supplierId = params?.id ?? "";
  const { user, dataVersion } = useApp();

  const [balance, setBalance] = useState<SupplierBalanceView | null>(null);
  const [entries, setEntries] = useState<SupplierLedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user || !supplierId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [balRes, txRes] = await Promise.all([
        supabase
          .from("v_supplier_balances")
          .select("*")
          .eq("supplier_id", supplierId)
          .maybeSingle(),
        supabase
          .from("supplier_ledger")
          .select("*")
          .eq("supplier_id", supplierId)
          .eq("is_deleted", false)
          .order("tx_date", { ascending: false })
          .order("created_at", { ascending: false }),
      ]);

      setBalance((balRes.data as SupplierBalanceView) ?? null);
      setEntries((txRes.data ?? []) as SupplierLedgerEntry[]);
    } finally {
      setLoading(false);
    }
  }, [supplierId, user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const net = Number(balance?.unsettled_net_balance ?? 0);
  const summarySpeech = balance
    ? net > 0
      ? `المورد ${balance.name}. لينا عنده ${Math.abs(net)} جنيه.`
      : net < 0
        ? `المورد ${balance.name}. علينا ليه ${Math.abs(net)} جنيه.`
        : `المورد ${balance.name}. الحساب متصفر حالياً.`
    : "المورد";

  return (
    <main className="father-mode min-h-screen bg-[#F2EFE9] pb-12">
      {/* Royal Cobalt Hero Masthead */}
      <header
        className="relative px-5 pb-14 pt-5 text-white lg:px-8 lg:pb-16 lg:pt-7"
        style={{
          background:
            "radial-gradient(circle at 20% 10%, rgba(96,165,250,0.28), transparent 45%), linear-gradient(155deg, #172554 0%, #1D4ED8 60%, #2563EB 100%)",
        }}
      >
        <div className="mx-auto max-w-md lg:max-w-5xl">
          <div className="flex items-center justify-between">
            <Link
              href="/view/suppliers"
              onClick={() => soundEffects.playTap()}
              aria-label="رجوع"
              className="flex h-13 w-13 items-center justify-center rounded-2xl bg-white/15 text-white backdrop-blur-md ring-1 ring-white/25 transition active:scale-95"
            >
              <ArrowRight size={28} strokeWidth={2.6} />
            </Link>

            <button
              type="button"
              onClick={() => {
                soundEffects.playTap();
                voiceSpeaker.speak(summarySpeech);
              }}
              aria-label="اقرأ ملخص المورد"
              className="flex h-13 w-13 items-center justify-center rounded-2xl bg-white/15 text-white backdrop-blur-md ring-1 ring-white/25 transition active:scale-95"
            >
              <Volume2 size={26} strokeWidth={2.4} />
            </button>
          </div>

          <div className="mt-5 flex flex-col items-center gap-3 text-center lg:flex-row lg:justify-between lg:text-right">
            <div className="flex flex-col items-center gap-3 lg:flex-row lg:gap-4">
              <PersonAvatar
                path={balance?.avatar_url}
                name={balance?.name}
                size={84}
                accentColor="#2563EB"
                className="border-4 border-white/80 shadow-xl"
              />
              <h1 className="text-2xl font-black text-white lg:text-3xl">
                {loading ? "..." : balance?.name ?? "مورد غير موجود"}
              </h1>
            </div>

            {balance && (
              <div
                className={`inline-flex items-center gap-2 rounded-full px-5 py-2 shadow-md ${
                  net > 0
                    ? "bg-emerald-500 text-white"
                    : net < 0
                      ? "bg-red-500 text-white"
                      : "bg-white/18 text-white ring-1 ring-white/25"
                }`}
              >
                {net > 0 ? (
                  <ArrowDownLeft size={22} strokeWidth={2.8} />
                ) : net < 0 ? (
                  <ArrowUpRight size={22} strokeWidth={2.8} />
                ) : null}
                <NumeralText
                  value={Math.abs(net)}
                  currency
                  className="text-3xl font-black leading-none"
                />
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Overlapping Alabaster Sheet (Responsive Grid on Desktop) */}
      <section className="sheet-surface relative z-10 mx-auto -mt-8 max-w-md rounded-t-[36px] px-4 pb-10 pt-6 lg:max-w-5xl lg:rounded-[32px] lg:p-7">
        {loading ? (
          <div className="grid gap-3 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-[26px] bg-slate-100"
              />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 py-16">
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-blue-50 text-blue-600">
              <Handshake size={40} strokeWidth={2.2} />
            </div>
            <button
              type="button"
              onClick={() => voiceSpeaker.speak("مفيش حركات مسجلة للمورد ده لسه")}
              className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-700"
            >
              <Volume2 size={28} />
            </button>
          </div>
        ) : (
          <div className="grid gap-3.5 md:grid-cols-2">
            {entries.map((entry) => (
              <VisualEntryCard
                key={entry.id}
                direction={entry.direction === "receivable" ? "in" : "out"}
                amount={Number(entry.amount)}
                dateISO={entry.tx_date}
                accentColor="#2563EB"
                speakText={`${
                  entry.direction === "receivable" ? "لينا عند" : "علينا لـ"
                } ${balance?.name ?? "المورد"} ${entry.amount} جنيه${
                  entry.is_settled ? "، مسددة" : ""
                }`}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
