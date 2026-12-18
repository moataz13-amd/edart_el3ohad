"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ClockAlert,
  MessageCircle,
  Wallet,
  Truck,
  Handshake,
  HandCoins,
  Sun,
  Camera,
  Users,
  Mic,
  Settings,
  ArrowDownLeft,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { DashboardSummaryView } from "@/lib/types/database";
import { NumeralText } from "@/components/shared/NumeralText";
import { LedgerTables, type LedgerModule } from "@/components/admin/LedgerTables";
import { ContactsSuppliersManager } from "@/components/admin/ContactsSuppliersManager";
import { VoiceLogsViewer } from "@/components/admin/VoiceLogsViewer";
import { SettingsPanel } from "@/components/admin/SettingsPanel";
import {
  buildDailySummaryText,
  shareTextReport,
} from "@/lib/utils/shareReport";
import { CashFlowBarChart } from "@/components/shared/CashFlowBarChart";
import { useCashFlow7Days } from "@/lib/hooks/useCashFlow7Days";

type AdminTab = LedgerModule | "directory" | "voice_logs" | "settings";

interface NavItem {
  id: AdminTab;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  accent: string;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "العمليات اليومية",
    items: [
      { id: "cash_receipts", label: "العهد والمقبوضات", icon: Wallet, accent: "#10B981" },
      { id: "trips", label: "النقلات", icon: Truck, accent: "#F97316" },
      { id: "daily", label: "اليومية", icon: Sun, accent: "#0EA5E9" },
      { id: "handovers", label: "التسليم", icon: Camera, accent: "#14B8A6" },
    ],
  },
  {
    title: "الحسابات والأشخاص",
    items: [
      { id: "suppliers", label: "حسابات الموردين", icon: Handshake, accent: "#3B82F6" },
      { id: "loans", label: "السلفات", icon: HandCoins, accent: "#8B5CF6" },
      { id: "directory", label: "السواقين والموردين", icon: Users, accent: "#E2E8F0" },
    ],
  },
  {
    title: "النظام",
    items: [
      { id: "voice_logs", label: "سجل الصوت", icon: Mic, accent: "#34D399" },
      { id: "settings", label: "الإعدادات", icon: Settings, accent: "#94A3B8" },
    ],
  },
];

const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export default function AdminDashboardPage() {
  const router = useRouter();
  const { user, authLoading, numeralSystem, dataVersion, contacts, suppliers } =
    useApp();
  const [activeTab, setActiveTab] = useState<AdminTab>("cash_receipts");
  const [summary, setSummary] = useState<DashboardSummaryView | null>(null);
  const [offScheduleTrigger, setOffScheduleTrigger] = useState(0);
  const cashFlowPoints = useCashFlow7Days(user?.id, dataVersion);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/admin/login");
    }
  }, [authLoading, user, router]);

  const loadSummary = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    const { data } = await supabase
      .from("v_dashboard_summary")
      .select("*")
      .maybeSingle();
    if (data) setSummary(data as DashboardSummaryView);
  }, [user]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary, dataVersion]);

  const handleShareDaily = async () => {
    if (!summary) return;
    const text = buildDailySummaryText(summary, numeralSystem);
    await shareTextReport("ملخص اليوم", text);
  };

  if (authLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F2EFE9] text-sm font-bold text-slate-500">
        جاري التحقق من الجلسة...
      </div>
    );
  }

  const currentItem =
    ALL_ITEMS.find((i) => i.id === activeTab) ?? ALL_ITEMS[0];
  const todayFormatted = new Intl.DateTimeFormat("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  return (
    <div className="flex min-h-screen bg-[#F2EFE9]">
      {/* Desktop Fixed RTL Ink Sidebar */}
      <aside className="sidebar-ink sticky top-0 hidden h-screen w-[268px] shrink-0 flex-col justify-between p-5 text-white lg:flex">
        <div>
          {/* Brand */}
          <div className="mb-7 flex items-center gap-3 px-1">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30">
              <Sparkles size={22} strokeWidth={2.4} />
            </div>
            <div>
              <div className="text-base font-black leading-tight text-white">
                إدارة العهد
              </div>
              <div className="text-[11px] font-semibold text-emerald-200/70">
                لوحة التحكم والعمليات
              </div>
            </div>
          </div>

          {/* Nav Groups */}
          <nav className="space-y-6">
            {NAV_GROUPS.map((group) => (
              <div key={group.title}>
                <p className="mb-2 px-3 text-[11px] font-bold tracking-wider text-white/40">
                  {group.title}
                </p>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-bold transition ${
                          active
                            ? "bg-white/14 text-white shadow-inner ring-1 ring-white/15"
                            : "text-white/65 hover:bg-white/8 hover:text-white"
                        }`}
                      >
                        <span
                          className="flex h-8 w-8 items-center justify-center rounded-xl"
                          style={{
                            backgroundColor: active
                              ? `${item.accent}28`
                              : "rgba(255,255,255,0.06)",
                            color: active ? item.accent : "#CBD5E1",
                          }}
                        >
                          <Icon size={17} strokeWidth={2.3} />
                        </span>
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Footer: Return to Father's Mode + Account */}
        <div className="space-y-3 border-t border-white/10 pt-4">
          <Link
            href="/"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500/20 px-4 py-2.5 text-xs font-extrabold text-emerald-200 ring-1 ring-emerald-400/25 transition hover:bg-emerald-500/30"
          >
            <ArrowRight size={15} />
            الرجوع لوضع الوالد
          </Link>
          <p className="truncate px-2 text-center text-[11px] font-medium text-white/40">
            {user.email}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header (shown below lg) */}
        <header className="masthead-emerald px-4 pb-4 pt-4 text-white lg:hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Link
                href="/"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/20"
              >
                <ArrowRight size={20} />
              </Link>
              <div>
                <h1 className="text-base font-black">لوحة الإدارة</h1>
                <p className="text-[11px] text-emerald-100/80">{todayFormatted}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleShareDaily()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-white shadow"
            >
              <MessageCircle size={15} /> واتساب
            </button>
          </div>

          <nav className="no-scrollbar mt-4 flex gap-2 overflow-x-auto pb-1">
            {ALL_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                    active
                      ? "bg-white text-slate-900 shadow"
                      : "bg-white/12 text-white/85"
                  }`}
                >
                  <Icon size={14} />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-8">
          {/* Desktop Top Workspace Header */}
          <div className="mb-6 hidden items-center justify-between gap-4 lg:flex">
            <div>
              <p className="text-xs font-bold text-slate-500">{todayFormatted}</p>
              <h1 className="mt-0.5 text-2xl font-black text-slate-900">
                {currentItem.label}
              </h1>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveTab("directory")}
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-extrabold text-slate-800 ring-1 ring-slate-200 transition hover:bg-slate-50"
              >
                <Users size={15} />
                السواقين ({contacts.length}) • الموردين ({suppliers.length})
              </button>
              <button
                type="button"
                onClick={() => void handleShareDaily()}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#0B3B2E] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#0F4C3A]"
              >
                <MessageCircle size={16} />
                مشاركة ملخص اليوم
              </button>
            </div>
          </div>

          {/* Bento KPI Grid */}
          {summary && (
            <section className="mb-6 grid gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
              {/* Featured Emerald Card */}
              <button
                type="button"
                onClick={() => setActiveTab("cash_receipts")}
                className="masthead-emerald flex flex-col justify-between rounded-[22px] p-4 text-right text-white shadow-md transition hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-100">
                    عهد ومقبوضات اليوم
                  </span>
                  <Wallet size={19} className="text-emerald-300" />
                </div>
                <NumeralText
                  value={
                    Number(summary.today_custodies_total) +
                    Number(summary.today_cash_received_total)
                  }
                  currency
                  showUnit
                  className="mt-3 text-2xl font-black tracking-tight"
                />
              </button>

              {/* Off-schedule Alert Card */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("cash_receipts");
                  setOffScheduleTrigger((n) => n + 1);
                }}
                className="admin-card flex flex-col justify-between bg-amber-50/90 p-4 text-right ring-1 ring-amber-200 transition hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between text-amber-800">
                  <span className="text-xs font-bold">وصلت في غير معادها</span>
                  <ClockAlert size={19} />
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <NumeralText
                    value={summary.off_schedule_total}
                    currency
                    showUnit
                    className="text-2xl font-black text-amber-900"
                  />
                  <span className="text-xs font-bold text-amber-700">
                    (<NumeralText value={summary.off_schedule_count} />)
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("trips")}
                className="admin-card flex flex-col justify-between p-4 text-right transition hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500">
                    نقدي النقلات
                  </span>
                  <Truck size={19} className="text-orange-600" />
                </div>
                <NumeralText
                  value={summary.today_trips_cash_total}
                  currency
                  showUnit
                  className="mt-3 text-2xl font-black text-slate-900"
                />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("loans")}
                className="admin-card flex flex-col justify-between p-4 text-right transition hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500">
                    متبقي السلفات
                  </span>
                  <HandCoins size={19} className="text-violet-600" />
                </div>
                <NumeralText
                  value={summary.open_loans_remaining_total}
                  currency
                  showUnit
                  className="mt-3 text-2xl font-black text-slate-900"
                />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("suppliers")}
                className="admin-card flex flex-col justify-between p-4 text-right transition hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500">
                    الموردين
                  </span>
                  <Handshake size={19} className="text-blue-600" />
                </div>
                <div className="mt-3 flex items-center gap-2 text-sm font-black">
                  <span className="inline-flex items-center gap-0.5 text-emerald-700">
                    <ArrowDownLeft size={14} />
                    <NumeralText
                      value={summary.suppliers_total_receivable}
                      currency
                    />
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-red-700">
                    <ArrowUpRight size={14} />
                    <NumeralText
                      value={summary.suppliers_total_payable}
                      currency
                    />
                  </span>
                </div>
              </button>
            </section>
          )}

          {/* 7-Day Cash Flow Chart on Overview Modules */}
          {activeTab !== "directory" &&
            activeTab !== "voice_logs" &&
            activeTab !== "settings" && (
              <section className="mb-6 hidden md:block">
                <CashFlowBarChart points={cashFlowPoints} />
              </section>
            )}

          {/* Active Workspace Content */}
          <section>
            {activeTab === "directory" ? (
              <ContactsSuppliersManager />
            ) : activeTab === "voice_logs" ? (
              <VoiceLogsViewer />
            ) : activeTab === "settings" ? (
              <SettingsPanel />
            ) : (
              <LedgerTables
                key={`${activeTab}-${offScheduleTrigger}`}
                activeModule={activeTab}
                initialOffScheduleOnly={
                  activeTab === "cash_receipts" && offScheduleTrigger > 0
                }
              />
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
