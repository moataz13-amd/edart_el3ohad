"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowRight,
  MessageCircle,
  Phone,
  Plus,
  CheckCircle2,
  Trash2,
  RotateCcw,
  Save,
  Eye,
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  Pencil,
  Printer,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { getSupabaseClient } from "@/lib/supabase/client";
import { AvatarUploader } from "@/components/admin/AvatarUploader";
import { NumeralText } from "@/components/shared/NumeralText";
import { getLocalTodayISO } from "@/lib/utils/formatCurrency";
import {
  buildSupplierStatementText,
  shareTextReport,
} from "@/lib/utils/shareReport";
import type {
  Supplier,
  SupplierBalanceView,
  SupplierDirection,
  SupplierLedgerEntry,
} from "@/lib/types/database";

type FilterMode = "active" | "unsettled" | "settled" | "deleted";

export default function AdminSupplierDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const supplierId = params?.id ?? "";
  const {
    user,
    authLoading,
    numeralSystem,
    refreshDirectory,
    bumpDataVersion,
    dataVersion,
  } = useApp();

  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [balance, setBalance] = useState<SupplierBalanceView | null>(null);
  const [entries, setEntries] = useState<SupplierLedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterMode>("active");

  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const today = getLocalTodayISO();
  const [txDir, setTxDir] = useState<SupplierDirection>("payable");
  const [txAmount, setTxAmount] = useState("");
  const [txDate, setTxDate] = useState(today);
  const [txNotes, setTxNotes] = useState("");
  const [addingTx, setAddingTx] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/admin/login");
    }
  }, [authLoading, user, router]);

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user || !supplierId) return;

    setLoading(true);
    try {
      const [supRes, balRes, txRes] = await Promise.all([
        supabase.from("suppliers").select("*").eq("id", supplierId).maybeSingle(),
        supabase
          .from("v_supplier_balances")
          .select("*")
          .eq("supplier_id", supplierId)
          .maybeSingle(),
        supabase
          .from("supplier_ledger")
          .select("*")
          .eq("supplier_id", supplierId)
          .order("tx_date", { ascending: false })
          .order("created_at", { ascending: false }),
      ]);

      const sup = (supRes.data as Supplier) ?? null;
      setSupplier(sup);
      if (sup) {
        setEditName(sup.name);
        setEditPhone(sup.phone ?? "");
        setEditNotes(sup.notes ?? "");
      }
      setBalance((balRes.data as SupplierBalanceView) ?? null);
      setEntries((txRes.data ?? []) as SupplierLedgerEntry[]);
    } finally {
      setLoading(false);
    }
  }, [supplierId, user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !supplier || !editName.trim()) return;
    setSavingProfile(true);
    try {
      await supabase
        .from("suppliers")
        .update({
          name: editName.trim(),
          phone: editPhone.trim() || null,
          notes: editNotes.trim() || null,
        })
        .eq("id", supplier.id);
      setEditingProfile(false);
      await refreshDirectory();
      bumpDataVersion();
      await load();
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUploaded = async (path: string) => {
    const supabase = getSupabaseClient();
    if (!supabase || !supplier) return;
    await supabase
      .from("suppliers")
      .update({ avatar_url: path })
      .eq("id", supplier.id);
    await refreshDirectory();
    await load();
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !user || !supplier || !txAmount) return;
    setAddingTx(true);
    try {
      await supabase.from("supplier_ledger").insert({
        user_id: user.id,
        supplier_id: supplier.id,
        direction: txDir,
        amount: Number(txAmount),
        tx_date: txDate || today,
        notes: txNotes.trim() || null,
      });
      setTxAmount("");
      setTxNotes("");
      bumpDataVersion();
      await load();
    } finally {
      setAddingTx(false);
    }
  };

  const toggleSettle = async (entry: SupplierLedgerEntry) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase
      .from("supplier_ledger")
      .update({ is_settled: !entry.is_settled })
      .eq("id", entry.id);
    bumpDataVersion();
    await load();
  };

  const toggleDelete = async (entry: SupplierLedgerEntry) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase
      .from("supplier_ledger")
      .update({ is_deleted: !entry.is_deleted })
      .eq("id", entry.id);
    bumpDataVersion();
    await load();
  };

  const handleShare = async () => {
    if (!balance) return;
    const text = buildSupplierStatementText(balance, entries, numeralSystem);
    await shareTextReport(`كشف حساب ${balance.name}`, text);
  };

  const visibleEntries = entries.filter((e) => {
    if (filter === "deleted") return e.is_deleted;
    if (e.is_deleted) return false;
    if (filter === "unsettled") return !e.is_settled;
    if (filter === "settled") return e.is_settled;
    return true;
  });

  const net = Number(balance?.unsettled_net_balance ?? 0);

  if (authLoading || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm font-bold text-slate-500">
        جاري تحميل صفحة المورد...
      </div>
    );
  }

  if (!supplier) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <div className="admin-card p-10">
          <p className="mb-4 text-lg font-extrabold text-slate-800">
            المورد غير موجود أو تم حذفه
          </p>
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white"
          >
            <ArrowRight size={16} /> الرجوع للوحة الإدارة
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#F2EFE9] pb-12">
      {/* Full-bleed Cobalt Hero Banner */}
      <section
        className="px-4 pb-16 pt-6 text-white sm:px-6"
        style={{
          background:
            "radial-gradient(circle at 18% 12%, rgba(96,165,250,0.28), transparent 44%), linear-gradient(150deg, #172554 0%, #1E40AF 58%, #2563EB 100%)",
        }}
      >
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Link
                href="/admin"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white backdrop-blur-md ring-1 ring-white/25 transition hover:bg-white/25"
                title="الرجوع للوحة الإدارة"
              >
                <ArrowRight size={22} />
              </Link>

              <AvatarUploader
                currentPath={supplier.avatar_url}
                name={supplier.name}
                size={72}
                onUploaded={(path) => void handleAvatarUploaded(path)}
              />

              <div>
                <span className="inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-blue-100">
                  دفتر حساب مورد
                </span>
                <h1 className="mt-1 text-2xl font-black sm:text-3xl">
                  {supplier.name}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs font-semibold text-blue-100">
                  {supplier.phone ? (
                    <a
                      href={`tel:${supplier.phone}`}
                      className="inline-flex items-center gap-1 hover:text-white hover:underline"
                    >
                      <Phone size={13} /> {supplier.phone}
                    </a>
                  ) : (
                    <span>بدون رقم هاتف</span>
                  )}
                  {supplier.notes && <span>• {supplier.notes}</span>}
                </div>
              </div>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2.5 text-xs font-bold text-white ring-1 ring-white/25 transition hover:bg-white/25"
              >
                <Printer size={15} /> طباعة
              </button>
              <Link
                href={`/view/suppliers/${supplier.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2.5 text-xs font-bold text-white ring-1 ring-white/25 transition hover:bg-white/25"
              >
                <Eye size={15} /> عرض الوالد
              </Link>
              <button
                type="button"
                onClick={() => setEditingProfile((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2.5 text-xs font-bold text-white ring-1 ring-white/25 transition hover:bg-white/25"
              >
                <Pencil size={14} /> {editingProfile ? "إلغاء" : "تعديل"}
              </button>
              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg transition hover:bg-emerald-600"
              >
                <MessageCircle size={16} /> كشف حساب واتساب
              </button>
            </div>
          </div>

          {editingProfile && (
            <form
              onSubmit={handleSaveProfile}
              className="mt-5 grid gap-3 rounded-2xl bg-white/10 p-4 backdrop-blur-md ring-1 ring-white/20 sm:grid-cols-4"
            >
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="اسم المورد"
                className="rounded-xl border border-white/20 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none"
              />
              <input
                type="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="رقم الهاتف"
                className="rounded-xl border border-white/20 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none"
              />
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="ملاحظات"
                className="rounded-xl border border-white/20 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Save size={15} /> حفظ
              </button>
            </form>
          )}
        </div>
      </section>

      <main className="mx-auto -mt-10 max-w-5xl px-4 sm:px-6">
        {/* Overlapping 3-column Balance Strip */}
        <section className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="admin-card flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-bold text-slate-500">
                إجمالي لينا عنده
              </p>
              <NumeralText
                value={balance?.total_receivable ?? 0}
                currency
                showUnit
                className="mt-1 block text-3xl font-black text-emerald-700"
              />
            </div>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <ArrowDownLeft size={26} strokeWidth={2.5} />
            </span>
          </div>

          <div className="admin-card flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-bold text-slate-500">إجمالي علينا ليه</p>
              <NumeralText
                value={balance?.total_payable ?? 0}
                currency
                showUnit
                className="mt-1 block text-3xl font-black text-red-700"
              />
            </div>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <ArrowUpRight size={26} strokeWidth={2.5} />
            </span>
          </div>

          <div
            className={`admin-card flex items-center justify-between p-5 ${
              net > 0
                ? "ring-2 ring-emerald-200"
                : net < 0
                  ? "ring-2 ring-red-200"
                  : ""
            }`}
          >
            <div>
              <p className="text-xs font-bold text-slate-600">
                {net > 0
                  ? "الصافي غير المسوى (لينا)"
                  : net < 0
                    ? "الصافي غير المسوى (علينا)"
                    : "الصافي (متصفر)"}
              </p>
              <NumeralText
                value={Math.abs(net)}
                currency
                showUnit
                className={`mt-1 block text-3xl font-black ${
                  net > 0
                    ? "text-emerald-700"
                    : net < 0
                      ? "text-red-700"
                      : "text-slate-700"
                }`}
              />
            </div>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <Scale size={24} strokeWidth={2.4} />
            </span>
          </div>
        </section>

        {/* Transaction Composer */}
        <form onSubmit={handleAddTx} className="no-print admin-card mb-6 p-5">
          <h2 className="mb-3 text-sm font-extrabold text-slate-800">
            تسجيل حركة جديدة لـ {supplier.name}
          </h2>
          <div className="grid gap-3 sm:grid-cols-5">
            <select
              value={txDir}
              onChange={(e) => setTxDir(e.target.value as SupplierDirection)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              <option value="payable">علينا للمورد</option>
              <option value="receivable">لينا عند المورد</option>
            </select>
            <input
              type="number"
              step="0.01"
              required
              placeholder="المبلغ"
              value={txAmount}
              onChange={(e) => setTxAmount(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            <input
              type="date"
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            <input
              type="text"
              placeholder="ملاحظة / بيان"
              value={txNotes}
              onChange={(e) => setTxNotes(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={addingTx}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
            >
              <Plus size={16} /> تسجيل الحركة
            </button>
          </div>
        </form>

        {/* Filter Strip */}
        <div className="no-print mb-4 flex flex-wrap gap-2">
          {(
            [
              { id: "active", label: "الكل" },
              { id: "unsettled", label: "غير مسدد" },
              { id: "settled", label: "مسدد" },
              { id: "deleted", label: "المحذوفات" },
            ] as Array<{ id: FilterMode; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                filter === item.id
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Transactions Table */}
        <div className="admin-card overflow-x-auto">
          {visibleEntries.length === 0 ? (
            <p className="py-12 text-center text-sm font-bold text-slate-400">
              لا توجد حركات مطابقة لهذا الفلتر.
            </p>
          ) : (
            <table className="min-w-full divide-y divide-slate-200 text-right text-sm">
              <thead className="bg-slate-50/90 text-xs font-extrabold text-slate-600">
                <tr>
                  <th className="px-4 py-3.5">الاتجاه</th>
                  <th className="px-4 py-3.5">المبلغ</th>
                  <th className="px-4 py-3.5">التاريخ</th>
                  <th className="px-4 py-3.5">البيان</th>
                  <th className="px-4 py-3.5">التسوية</th>
                  <th className="px-4 py-3.5">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="transition hover:bg-slate-50/70"
                  >
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                          entry.direction === "receivable"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {entry.direction === "receivable" ? (
                          <ArrowDownLeft size={13} />
                        ) : (
                          <ArrowUpRight size={13} />
                        )}
                        {entry.direction === "receivable" ? "لينا" : "علينا"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-base font-black text-slate-900">
                      <NumeralText value={entry.amount} currency showUnit />
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-600">
                      {entry.tx_date}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {entry.notes || "—"}
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => void toggleSettle(entry)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition ${
                          entry.is_settled
                            ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        <CheckCircle2 size={13} />
                        {entry.is_settled ? "مسدد" : "غير مسدد"}
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => void toggleDelete(entry)}
                        title={entry.is_deleted ? "استعادة" : "حذف"}
                        className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                      >
                        {entry.is_deleted ? (
                          <RotateCcw size={16} />
                        ) : (
                          <Trash2 size={16} />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  );
}
