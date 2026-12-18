"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, Volume2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { getSupabaseClient } from "@/lib/supabase/client";
import { CATEGORY_THEMES, type CategorySlug } from "@/lib/constants/theme";
import { VisualEntryCard } from "@/components/father/VisualEntryCard";
import { NumeralText } from "@/components/shared/NumeralText";
import { soundEffects } from "@/lib/services/soundEffects";
import { voiceSpeaker } from "@/lib/services/voiceSpeaker";
import type {
  CashReceipt,
  DailyLog,
  Handover,
  LoanBalanceView,
  SupplierBalanceView,
  Trip,
} from "@/lib/types/database";

interface EntryItem {
  id: string;
  direction?: "in" | "out" | null;
  amount: number | null;
  dateISO?: string | null;
  isOffSchedule?: boolean;
  avatarPath?: string | null;
  personName?: string | null;
  speakText: string;
  receiptPath?: string | null;
}

const VALID_SLUGS: CategorySlug[] = [
  "custody",
  "trips",
  "suppliers",
  "loans",
  "daily",
  "handovers",
];

const HERO_GRADIENTS: Record<CategorySlug, string> = {
  custody: "linear-gradient(150deg, #064E3B 0%, #059669 100%)",
  trips: "linear-gradient(150deg, #7C2D12 0%, #EA580C 100%)",
  suppliers: "linear-gradient(150deg, #1E3A8A 0%, #2563EB 100%)",
  loans: "linear-gradient(150deg, #4C1D95 0%, #7C3AED 100%)",
  daily: "linear-gradient(150deg, #0C4A6E 0%, #0284C7 100%)",
  handovers: "linear-gradient(150deg, #134E4A 0%, #0D9488 100%)",
};

export default function ViewCategoryPage() {
  const params = useParams<{ category: string }>();
  const rawSlug = params?.category ?? "custody";
  const slug: CategorySlug = VALID_SLUGS.includes(rawSlug as CategorySlug)
    ? (rawSlug as CategorySlug)
    : "custody";

  const theme = CATEGORY_THEMES[slug];
  const Icon = theme.icon;

  const { user, dataVersion } = useApp();
  const [entries, setEntries] = useState<EntryItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setEntries([]);
      setTotal(0);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      if (slug === "custody") {
        const { data } = await supabase
          .from("cash_receipts")
          .select("*")
          .eq("is_deleted", false)
          .order("received_date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(50);

        const rows = (data ?? []) as CashReceipt[];
        setTotal(rows.reduce((sum, r) => sum + Number(r.amount), 0));
        setEntries(
          rows.map((r) => ({
            id: r.id,
            direction: "in",
            amount: Number(r.amount),
            dateISO: r.received_date,
            isOffSchedule: r.is_off_schedule,
            personName: r.source_name,
            speakText: `${r.type === "custody" ? "عهدة" : "فلوس وصلت"} بقيمة ${r.amount} جنيه${
              r.source_name ? ` من ${r.source_name}` : ""
            }${r.is_off_schedule ? "، وصلت في غير معادها" : ""}`,
          }))
        );
      } else if (slug === "trips") {
        const { data } = await supabase
          .from("trips")
          .select("*, driver:contacts(id, full_name, avatar_url, phone)")
          .eq("is_deleted", false)
          .order("trip_date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(50);

        const rows = (data ?? []) as Trip[];
        setTotal(rows.reduce((sum, t) => sum + Number(t.cash_amount), 0));
        setEntries(
          rows.map((t) => ({
            id: t.id,
            direction: "in",
            amount: Number(t.cash_amount),
            dateISO: t.trip_date,
            avatarPath: t.driver?.avatar_url,
            personName: t.driver?.full_name,
            speakText: `نقلة ${t.trip_type}${
              t.driver?.full_name ? ` مع السواق ${t.driver.full_name}` : ""
            }، نقدي ${t.cash_amount} جنيه`,
          }))
        );
      } else if (slug === "suppliers") {
        const { data } = await supabase
          .from("v_supplier_balances")
          .select("*")
          .order("name");

        const rows = (data ?? []) as SupplierBalanceView[];
        const netTotal = rows.reduce(
          (sum, s) => sum + Number(s.unsettled_net_balance),
          0
        );
        setTotal(Math.abs(netTotal));
        setEntries(
          rows.map((s) => {
            const net = Number(s.unsettled_net_balance);
            const dir: "in" | "out" | null =
              net > 0 ? "in" : net < 0 ? "out" : null;
            return {
              id: s.supplier_id,
              direction: dir,
              amount: Math.abs(net),
              avatarPath: s.avatar_url,
              personName: s.name,
              speakText:
                net > 0
                  ? `المورد ${s.name}، لينا عنده ${Math.abs(net)} جنيه`
                  : net < 0
                    ? `المورد ${s.name}، علينا ليه ${Math.abs(net)} جنيه`
                    : `المورد ${s.name}، الحساب متصفر`,
            };
          })
        );
      } else if (slug === "loans") {
        const { data } = await supabase
          .from("v_loan_balances")
          .select("*")
          .eq("is_deleted", false)
          .order("loan_date", { ascending: false })
          .limit(50);

        const rows = (data ?? []) as LoanBalanceView[];
        setTotal(
          rows
            .filter((l) => l.status !== "closed")
            .reduce((sum, l) => sum + Number(l.remaining_amount), 0)
        );
        setEntries(
          rows.map((l) => ({
            id: l.id,
            direction: l.direction === "taken" ? "in" : "out",
            amount: Number(l.remaining_amount),
            dateISO: l.loan_date,
            avatarPath: l.contact_avatar_url,
            personName: l.contact_name || l.notes,
            speakText: `${l.direction === "given" ? "سلفة لـ" : "سلفة من"} ${
              l.contact_name || l.notes || "شخص"
            }، المتبقي ${l.remaining_amount} جنيه`,
          }))
        );
      } else if (slug === "daily") {
        const { data } = await supabase
          .from("daily_logs")
          .select("*, contact:contacts(id, full_name, avatar_url, phone)")
          .eq("is_deleted", false)
          .order("log_date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(50);

        const rows = (data ?? []) as DailyLog[];
        const net = rows.reduce(
          (sum, r) =>
            sum + (r.direction === "in" ? Number(r.amount) : -Number(r.amount)),
          0
        );
        setTotal(net);
        setEntries(
          rows.map((r) => ({
            id: r.id,
            direction: r.direction,
            amount: Number(r.amount),
            dateISO: r.log_date,
            avatarPath: r.contact?.avatar_url,
            personName: r.contact?.full_name,
            speakText: `${r.title}، ${r.direction === "in" ? "داخل" : "خارج"} ${r.amount} جنيه`,
          }))
        );
      } else if (slug === "handovers") {
        const { data } = await supabase
          .from("handovers")
          .select("*")
          .eq("is_deleted", false)
          .order("handover_date", { ascending: false })
          .limit(50);

        const rows = (data ?? []) as Handover[];
        setTotal(rows.reduce((sum, h) => sum + Number(h.amount ?? 0), 0));
        setEntries(
          rows.map((h) => ({
            id: h.id,
            direction: null,
            amount: h.amount !== null ? Number(h.amount) : null,
            dateISO: h.handover_date,
            personName: h.received_by || h.delivered_by,
            receiptPath: h.receipt_image_url,
            speakText: `${h.description}${
              h.amount ? ` بمبلغ ${h.amount} جنيه` : ""
            }`,
          }))
        );
      }
    } finally {
      setLoading(false);
    }
  }, [slug, user]);

  useEffect(() => {
    void fetchData();
  }, [fetchData, dataVersion]);

  const headerSpeech = `${theme.label}. الإجمالي ${total} جنيه. عدد الحركات ${entries.length}.`;

  return (
    <main className="father-mode min-h-screen bg-[#F2EFE9] pb-12">
      {/* Colored Category Masthead */}
      <header
        className="relative px-5 pb-14 pt-5 text-white lg:px-8 lg:pb-16 lg:pt-7"
        style={{ background: HERO_GRADIENTS[slug] }}
      >
        <div className="mx-auto max-w-md lg:max-w-6xl">
          <div className="flex items-center justify-between">
            <Link
              href="/"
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
                voiceSpeaker.speak(headerSpeech);
              }}
              aria-label="اقرأ الملخص"
              className="flex h-13 w-13 items-center justify-center rounded-2xl bg-white/15 text-white backdrop-blur-md ring-1 ring-white/25 transition active:scale-95"
            >
              <Volume2 size={26} strokeWidth={2.4} />
            </button>
          </div>

          <div className="mt-5 flex flex-col items-center text-center lg:flex-row lg:justify-between lg:text-right">
            <div className="flex flex-col items-center gap-3 lg:flex-row lg:gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-[22px] bg-white/18 ring-1 ring-white/25">
                <Icon size={34} strokeWidth={2.3} />
              </div>
              <div>
                <span className="text-xs font-extrabold text-white/80">
                  {theme.label}
                </span>
                <p className="hidden text-xs font-medium text-white/70 lg:block">
                  عدد الحركات: <NumeralText value={entries.length} />
                </p>
              </div>
            </div>
            <NumeralText
              value={total}
              currency
              className="mt-2 text-5xl font-black tracking-tight text-white lg:mt-0 lg:text-6xl"
            />
          </div>

          {/* Desktop Quick Category Switcher */}
          <nav className="no-scrollbar mt-6 hidden items-center gap-2 overflow-x-auto lg:flex">
            {VALID_SLUGS.map((s) => {
              const t = CATEGORY_THEMES[s];
              const NavIcon = t.icon;
              const isCurrent = s === slug;
              return (
                <Link
                  key={s}
                  href={`/view/${s}`}
                  onClick={() => soundEffects.playTap()}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                    isCurrent
                      ? "bg-white text-slate-900 shadow-sm"
                      : "bg-white/14 text-white/90 hover:bg-white/22"
                  }`}
                >
                  <NavIcon size={15} strokeWidth={2.4} />
                  {t.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Overlapping Alabaster Sheet (Responsive Grid on Desktop) */}
      <section className="sheet-surface relative z-10 mx-auto -mt-8 max-w-md rounded-t-[36px] px-4 pb-10 pt-6 lg:max-w-6xl lg:rounded-[32px] lg:p-7">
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
            <div
              className="flex h-20 w-20 items-center justify-center rounded-3xl"
              style={{ backgroundColor: theme.bgTint, color: theme.color }}
            >
              <Icon size={40} strokeWidth={2.2} />
            </div>
            <button
              type="button"
              onClick={() => voiceSpeaker.speak("مفيش حاجة مسجلة هنا لسه")}
              className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-700"
            >
              <Volume2 size={28} />
            </button>
          </div>
        ) : (
          <div className="grid gap-3.5 md:grid-cols-2">
            {entries.map((item) => (
              <VisualEntryCard
                key={item.id}
                direction={item.direction}
                amount={item.amount}
                dateISO={item.dateISO}
                isOffSchedule={item.isOffSchedule}
                avatarPath={item.avatarPath}
                personName={item.personName}
                accentColor={theme.color}
                speakText={item.speakText}
                receiptPath={item.receiptPath}
                href={
                  slug === "suppliers"
                    ? `/view/suppliers/${item.id}`
                    : undefined
                }
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
