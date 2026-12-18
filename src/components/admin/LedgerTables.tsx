"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Trash2,
  RotateCcw,
  CheckCircle2,
  ClockAlert,
  Banknote,
  UserPlus,
  ExternalLink,
  X,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { useApp } from "@/components/providers/AppProvider";
import { NumeralText } from "@/components/shared/NumeralText";
import { getLocalTodayISO } from "@/lib/utils/formatCurrency";
import type {
  CashReceipt,
  CashReceiptType,
  DailyDirection,
  DailyLog,
  Handover,
  HandoverRefType,
  LoanBalanceView,
  LoanDirection,
  SupplierDirection,
  SupplierLedgerEntry,
  Trip,
} from "@/lib/types/database";

export type LedgerModule =
  | "cash_receipts"
  | "trips"
  | "suppliers"
  | "loans"
  | "daily"
  | "handovers";

export function LedgerTables({
  activeModule,
  initialOffScheduleOnly = false,
}: {
  activeModule: LedgerModule;
  initialOffScheduleOnly?: boolean;
}) {
  const { user, contacts, suppliers, refreshDirectory, dataVersion, bumpDataVersion } =
    useApp();
  const [showDeleted, setShowDeleted] = useState(false);
  const [offScheduleOnly, setOffScheduleOnly] = useState(initialOffScheduleOnly);
  const [loading, setLoading] = useState(true);

  const [receipts, setReceipts] = useState<CashReceipt[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [supplierRows, setSupplierRows] = useState<SupplierLedgerEntry[]>([]);
  const [loans, setLoans] = useState<LoanBalanceView[]>([]);
  const [dailyRows, setDailyRows] = useState<DailyLog[]>([]);
  const [handovers, setHandovers] = useState<Handover[]>([]);

  // Inline quick-add driver / supplier state
  const [showQuickDriver, setShowQuickDriver] = useState(false);
  const [quickDriverName, setQuickDriverName] = useState("");
  const [quickDriverPhone, setQuickDriverPhone] = useState("");
  const [savingDriver, setSavingDriver] = useState(false);

  const [showQuickSupplier, setShowQuickSupplier] = useState(false);
  const [quickSupplierName, setQuickSupplierName] = useState("");
  const [quickSupplierPhone, setQuickSupplierPhone] = useState("");
  const [savingSupplier, setSavingSupplier] = useState(false);

  // Quick-add form states
  const today = getLocalTodayISO();
  const [rType, setRType] = useState<CashReceiptType>("custody");
  const [rSource, setRSource] = useState("");
  const [rAmount, setRAmount] = useState("");
  const [rExpectedDate, setRExpectedDate] = useState("");
  const [rReceivedDate, setRReceivedDate] = useState(today);
  const [rManualOff, setRManualOff] = useState(false);

  const [tType, setTType] = useState("");
  const [tDriverId, setTDriverId] = useState("");
  const [tCash, setTCash] = useState("");
  const [tTotal, setTTotal] = useState("");
  const [tDate, setTDate] = useState(today);

  const [sSupId, setSSupId] = useState("");
  const [sDir, setSDir] = useState<SupplierDirection>("payable");
  const [sAmount, setSAmount] = useState("");
  const [sDate, setSDate] = useState(today);
  const [sNotes, setSNotes] = useState("");

  const [lContactId, setLContactId] = useState("");
  const [lDir, setLDir] = useState<LoanDirection>("given");
  const [lAmount, setLAmount] = useState("");
  const [lDate, setLDate] = useState(today);
  const [lNotes, setLNotes] = useState("");

  const [dDir, setDDir] = useState<DailyDirection>("out");
  const [dTitle, setDTitle] = useState("");
  const [dContactId, setDContactId] = useState("");
  const [dAmount, setDAmount] = useState("");
  const [dDate, setDDate] = useState(today);

  const [hRefType, setHRefType] = useState<HandoverRefType>("general");
  const [hDeliveredBy, setHDeliveredBy] = useState("");
  const [hReceivedBy, setHReceivedBy] = useState("");
  const [hDesc, setHDesc] = useState("");
  const [hAmount, setHAmount] = useState("");

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    setLoading(true);
    try {
      if (activeModule === "cash_receipts") {
        let q = supabase
          .from("cash_receipts")
          .select("*")
          .eq("is_deleted", showDeleted)
          .order("received_date", { ascending: false })
          .order("created_at", { ascending: false });
        if (offScheduleOnly) q = q.eq("is_off_schedule", true);
        const { data } = await q.limit(100);
        setReceipts((data ?? []) as CashReceipt[]);
      } else if (activeModule === "trips") {
        const { data } = await supabase
          .from("trips")
          .select("*, driver:contacts(id, full_name, avatar_url, phone)")
          .eq("is_deleted", showDeleted)
          .order("trip_date", { ascending: false })
          .limit(100);
        setTrips((data ?? []) as Trip[]);
      } else if (activeModule === "suppliers") {
        const { data } = await supabase
          .from("supplier_ledger")
          .select("*, supplier:suppliers(id, name, avatar_url, phone)")
          .eq("is_deleted", showDeleted)
          .order("tx_date", { ascending: false })
          .limit(100);
        setSupplierRows((data ?? []) as SupplierLedgerEntry[]);
      } else if (activeModule === "loans") {
        const { data } = await supabase
          .from("v_loan_balances")
          .select("*")
          .eq("is_deleted", showDeleted)
          .order("loan_date", { ascending: false })
          .limit(100);
        setLoans((data ?? []) as LoanBalanceView[]);
      } else if (activeModule === "daily") {
        const { data } = await supabase
          .from("daily_logs")
          .select("*, contact:contacts(id, full_name, avatar_url, phone)")
          .eq("is_deleted", showDeleted)
          .order("log_date", { ascending: false })
          .limit(100);
        setDailyRows((data ?? []) as DailyLog[]);
      } else if (activeModule === "handovers") {
        const { data } = await supabase
          .from("handovers")
          .select("*")
          .eq("is_deleted", showDeleted)
          .order("handover_date", { ascending: false })
          .limit(100);
        setHandovers((data ?? []) as Handover[]);
      }
    } finally {
      setLoading(false);
    }
  }, [activeModule, showDeleted, offScheduleOnly, user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const handleQuickAddDriver = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user || !quickDriverName.trim()) return;
    setSavingDriver(true);
    try {
      const { data, error } = await supabase
        .from("contacts")
        .insert({
          user_id: user.id,
          full_name: quickDriverName.trim(),
          phone: quickDriverPhone.trim() || null,
          role: "driver",
        })
        .select("id")
        .single();
      if (!error && data?.id) {
        await refreshDirectory();
        setTDriverId(data.id as string);
        setQuickDriverName("");
        setQuickDriverPhone("");
        setShowQuickDriver(false);
      }
    } finally {
      setSavingDriver(false);
    }
  };

  const handleQuickAddSupplier = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user || !quickSupplierName.trim()) return;
    setSavingSupplier(true);
    try {
      const { data, error } = await supabase
        .from("suppliers")
        .insert({
          user_id: user.id,
          name: quickSupplierName.trim(),
          phone: quickSupplierPhone.trim() || null,
        })
        .select("id")
        .single();
      if (!error && data?.id) {
        await refreshDirectory();
        setSSupId(data.id as string);
        setQuickSupplierName("");
        setQuickSupplierPhone("");
        setShowQuickSupplier(false);
      }
    } finally {
      setSavingSupplier(false);
    }
  };

  const toggleSoftDelete = async (
    table: string,
    id: string,
    nextDeleted: boolean
  ) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase.from(table).update({ is_deleted: nextDeleted }).eq("id", id);
    bumpDataVersion();
    void load();
  };

  const toggleSettleSupplier = async (id: string, current: boolean) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase
      .from("supplier_ledger")
      .update({ is_settled: !current })
      .eq("id", id);
    bumpDataVersion();
    void load();
  };

  const recordLoanPayment = async (loan: LoanBalanceView) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const raw = prompt(
      `إضافة دفعة للسلفة (المتبقي: ${loan.remaining_amount} ج):`,
      String(loan.remaining_amount)
    );
    if (!raw) return;
    const pay = Number(raw);
    if (!Number.isFinite(pay) || pay <= 0) return;
    const nextPaid = Math.min(Number(loan.amount), Number(loan.paid_amount) + pay);
    const nextStatus =
      nextPaid >= Number(loan.amount)
        ? "closed"
        : nextPaid > 0
          ? "partial"
          : "open";
    await supabase
      .from("loans")
      .update({ paid_amount: nextPaid, status: nextStatus })
      .eq("id", loan.id);
    bumpDataVersion();
    void load();
  };

  const toggleHandoverStatus = async (h: Handover) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase
      .from("handovers")
      .update({ status: h.status === "confirmed" ? "pending" : "confirmed" })
      .eq("id", h.id);
    bumpDataVersion();
    void load();
  };

  // Add Handlers
  const addReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !user || !rAmount) return;
    await supabase.from("cash_receipts").insert({
      user_id: user.id,
      type: rType,
      source_name: rSource.trim() || null,
      amount: Number(rAmount),
      expected_date: rExpectedDate || null,
      received_date: rReceivedDate || today,
      manual_off_schedule: rManualOff,
    });
    setRSource("");
    setRAmount("");
    setRExpectedDate("");
    setRManualOff(false);
    bumpDataVersion();
    void load();
  };

  const addTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !user || !tType.trim() || !tCash) return;
    await supabase.from("trips").insert({
      user_id: user.id,
      trip_type: tType.trim(),
      driver_id: tDriverId || null,
      cash_amount: Number(tCash),
      total_amount: tTotal ? Number(tTotal) : null,
      trip_date: tDate || today,
    });
    setTType("");
    setTCash("");
    setTTotal("");
    bumpDataVersion();
    void load();
  };

  const addSupplierTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !user || !sSupId || !sAmount) return;
    await supabase.from("supplier_ledger").insert({
      user_id: user.id,
      supplier_id: sSupId,
      direction: sDir,
      amount: Number(sAmount),
      tx_date: sDate || today,
      notes: sNotes.trim() || null,
    });
    setSAmount("");
    setSNotes("");
    bumpDataVersion();
    void load();
  };

  const addLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !user || !lAmount) return;
    await supabase.from("loans").insert({
      user_id: user.id,
      contact_id: lContactId || null,
      direction: lDir,
      amount: Number(lAmount),
      loan_date: lDate || today,
      notes: lNotes.trim() || null,
    });
    setLAmount("");
    setLNotes("");
    bumpDataVersion();
    void load();
  };

  const addDaily = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !user || !dTitle.trim() || !dAmount) return;
    await supabase.from("daily_logs").insert({
      user_id: user.id,
      direction: dDir,
      title: dTitle.trim(),
      contact_id: dContactId || null,
      amount: Number(dAmount),
      log_date: dDate || today,
    });
    setDTitle("");
    setDAmount("");
    bumpDataVersion();
    void load();
  };

  const addHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !user || !hDesc.trim()) return;
    await supabase.from("handovers").insert({
      user_id: user.id,
      reference_type: hRefType,
      delivered_by: hDeliveredBy.trim() || null,
      received_by: hReceivedBy.trim() || null,
      description: hDesc.trim(),
      amount: hAmount ? Number(hAmount) : null,
      status: "pending",
    });
    setHDeliveredBy("");
    setHReceivedBy("");
    setHDesc("");
    setHAmount("");
    bumpDataVersion();
    void load();
  };

  const inputClass =
    "rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm focus:border-slate-400 focus:bg-white focus:outline-none";

  const activeRowCount =
    activeModule === "cash_receipts"
      ? receipts.length
      : activeModule === "trips"
        ? trips.length
        : activeModule === "suppliers"
          ? supplierRows.length
          : activeModule === "loans"
            ? loans.length
            : activeModule === "daily"
              ? dailyRows.length
              : handovers.length;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {activeModule === "cash_receipts" && (
            <button
              type="button"
              onClick={() => setOffScheduleOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ring-1 transition ${
                offScheduleOnly
                  ? "bg-amber-500 text-white ring-amber-500"
                  : "bg-white text-amber-700 ring-amber-200 hover:bg-amber-50"
              }`}
            >
              <ClockAlert size={15} />
              وصلت في غير معادها
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowDeleted((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ring-1 transition ${
              showDeleted
                ? "bg-slate-800 text-white ring-slate-800"
                : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            <Trash2 size={14} />
            {showDeleted ? "عرض المحذوفات" : "المحذوفات"}
          </button>
        </div>

        {/* Inline quick-add buttons */}
        {!showDeleted && activeModule === "trips" && (
          <button
            type="button"
            onClick={() => setShowQuickDriver((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-50 px-3.5 py-2 text-xs font-bold text-orange-700 ring-1 ring-orange-200 transition hover:bg-orange-100"
          >
            <UserPlus size={15} /> سواق جديد
          </button>
        )}

        {!showDeleted && activeModule === "suppliers" && (
          <button
            type="button"
            onClick={() => setShowQuickSupplier((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 ring-1 ring-blue-200 transition hover:bg-blue-100"
          >
            <Plus size={15} /> مورد جديد
          </button>
        )}
      </div>

      {/* Inline Quick Add Driver Drawer */}
      {showQuickDriver && activeModule === "trips" && (
        <div className="admin-card flex flex-wrap items-center gap-3 bg-orange-50/50 p-4 ring-1 ring-orange-200">
          <input
            type="text"
            placeholder="اسم السواق الجديد"
            value={quickDriverName}
            onChange={(e) => setQuickDriverName(e.target.value)}
            className="flex-1 min-w-[160px] rounded-xl border border-orange-200 bg-white px-3.5 py-2 text-sm focus:border-orange-500 focus:outline-none"
          />
          <input
            type="tel"
            placeholder="رقم الهاتف (اختياري)"
            value={quickDriverPhone}
            onChange={(e) => setQuickDriverPhone(e.target.value)}
            className="w-full sm:w-48 rounded-xl border border-orange-200 bg-white px-3.5 py-2 text-sm focus:border-orange-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={savingDriver || !quickDriverName.trim()}
            onClick={() => void handleQuickAddDriver()}
            className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-50"
          >
            {savingDriver ? "جاري الحفظ..." : "حفظ واختيار"}
          </button>
          <button
            type="button"
            onClick={() => setShowQuickDriver(false)}
            className="rounded-xl p-2 text-slate-500 hover:bg-white"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* Inline Quick Add Supplier Drawer */}
      {showQuickSupplier && activeModule === "suppliers" && (
        <div className="admin-card flex flex-wrap items-center gap-3 bg-blue-50/50 p-4 ring-1 ring-blue-200">
          <input
            type="text"
            placeholder="اسم المورد / الشركة الجديدة"
            value={quickSupplierName}
            onChange={(e) => setQuickSupplierName(e.target.value)}
            className="flex-1 min-w-[160px] rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
          <input
            type="tel"
            placeholder="رقم الهاتف (اختياري)"
            value={quickSupplierPhone}
            onChange={(e) => setQuickSupplierPhone(e.target.value)}
            className="w-full sm:w-48 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={savingSupplier || !quickSupplierName.trim()}
            onClick={() => void handleQuickAddSupplier()}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {savingSupplier ? "جاري الحفظ..." : "حفظ واختيار"}
          </button>
          <button
            type="button"
            onClick={() => setShowQuickSupplier(false)}
            className="rounded-xl p-2 text-slate-500 hover:bg-white"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* Add Forms */}
      {!showDeleted && activeModule === "cash_receipts" && (
        <form
          onSubmit={addReceipt}
          className="admin-card grid gap-2.5 p-4 sm:grid-cols-6"
        >
          <select
            value={rType}
            onChange={(e) => setRType(e.target.value as CashReceiptType)}
            className={inputClass}
          >
            <option value="custody">عهدة</option>
            <option value="cash_received">فلوس مقبوضة</option>
          </select>
          <input
            type="text"
            placeholder="المصدر / الاسم"
            value={rSource}
            onChange={(e) => setRSource(e.target.value)}
            className={inputClass}
          />
          <input
            type="number"
            step="0.01"
            required
            placeholder="المبلغ"
            value={rAmount}
            onChange={(e) => setRAmount(e.target.value)}
            className={inputClass}
          />
          <input
            type="date"
            value={rReceivedDate}
            onChange={(e) => setRReceivedDate(e.target.value)}
            title="تاريخ الوصول"
            className={inputClass}
          />
          <input
            type="date"
            value={rExpectedDate}
            onChange={(e) => setRExpectedDate(e.target.value)}
            title="المعاد المتوقع"
            className={inputClass}
          />
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1 text-xs font-bold text-amber-700">
              <input
                type="checkbox"
                checked={rManualOff}
                onChange={(e) => setRManualOff(e.target.checked)}
              />
              متأخرة
            </label>
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
            >
              <Plus size={16} /> إضافة
            </button>
          </div>
        </form>
      )}

      {!showDeleted && activeModule === "trips" && (
        <form
          onSubmit={addTrip}
          className="admin-card grid gap-2.5 p-4 sm:grid-cols-6"
        >
          <input
            type="text"
            required
            placeholder="نوع النقلة (رمل/زلط)"
            value={tType}
            onChange={(e) => setTType(e.target.value)}
            className={inputClass}
          />
          <select
            value={tDriverId}
            onChange={(e) => setTDriverId(e.target.value)}
            className={inputClass}
          >
            <option value="">اختر السواق</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name}
              </option>
            ))}
          </select>
          <input
            type="number"
            step="0.01"
            required
            placeholder="النقدي"
            value={tCash}
            onChange={(e) => setTCash(e.target.value)}
            className={inputClass}
          />
          <input
            type="number"
            step="0.01"
            placeholder="الإجمالي (اختياري)"
            value={tTotal}
            onChange={(e) => setTTotal(e.target.value)}
            className={inputClass}
          />
          <input
            type="date"
            value={tDate}
            onChange={(e) => setTDate(e.target.value)}
            className={inputClass}
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-orange-600 px-3 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-orange-700"
          >
            <Plus size={16} /> إضافة
          </button>
        </form>
      )}

      {!showDeleted && activeModule === "suppliers" && (
        <form
          onSubmit={addSupplierTx}
          className="admin-card grid gap-2.5 p-4 sm:grid-cols-6"
        >
          <select
            required
            value={sSupId}
            onChange={(e) => setSSupId(e.target.value)}
            className={inputClass}
          >
            <option value="">اختر المورد</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={sDir}
            onChange={(e) => setSDir(e.target.value as SupplierDirection)}
            className={inputClass}
          >
            <option value="payable">علينا للمورد</option>
            <option value="receivable">لينا عند المورد</option>
          </select>
          <input
            type="number"
            step="0.01"
            required
            placeholder="المبلغ"
            value={sAmount}
            onChange={(e) => setSAmount(e.target.value)}
            className={inputClass}
          />
          <input
            type="date"
            value={sDate}
            onChange={(e) => setSDate(e.target.value)}
            className={inputClass}
          />
          <input
            type="text"
            placeholder="ملاحظة"
            value={sNotes}
            onChange={(e) => setSNotes(e.target.value)}
            className={inputClass}
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-blue-600 px-3 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus size={16} /> إضافة
          </button>
        </form>
      )}

      {!showDeleted && activeModule === "loans" && (
        <form
          onSubmit={addLoan}
          className="admin-card grid gap-2.5 p-4 sm:grid-cols-6"
        >
          <select
            value={lContactId}
            onChange={(e) => setLContactId(e.target.value)}
            className={inputClass}
          >
            <option value="">اختر الشخص</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name}
              </option>
            ))}
          </select>
          <select
            value={lDir}
            onChange={(e) => setLDir(e.target.value as LoanDirection)}
            className={inputClass}
          >
            <option value="given">سلّفت (خارج)</option>
            <option value="taken">استلفت (داخل)</option>
          </select>
          <input
            type="number"
            step="0.01"
            required
            placeholder="المبلغ"
            value={lAmount}
            onChange={(e) => setLAmount(e.target.value)}
            className={inputClass}
          />
          <input
            type="date"
            value={lDate}
            onChange={(e) => setLDate(e.target.value)}
            className={inputClass}
          />
          <input
            type="text"
            placeholder="ملاحظة / اسم"
            value={lNotes}
            onChange={(e) => setLNotes(e.target.value)}
            className={inputClass}
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-violet-600 px-3 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-violet-700"
          >
            <Plus size={16} /> إضافة
          </button>
        </form>
      )}

      {!showDeleted && activeModule === "daily" && (
        <form
          onSubmit={addDaily}
          className="admin-card grid gap-2.5 p-4 sm:grid-cols-6"
        >
          <select
            value={dDir}
            onChange={(e) => setDDir(e.target.value as DailyDirection)}
            className={inputClass}
          >
            <option value="out">مصروف / يومية</option>
            <option value="in">إيراد / داخل</option>
          </select>
          <input
            type="text"
            required
            placeholder="الوصف"
            value={dTitle}
            onChange={(e) => setDTitle(e.target.value)}
            className={inputClass}
          />
          <select
            value={dContactId}
            onChange={(e) => setDContactId(e.target.value)}
            className={inputClass}
          >
            <option value="">بدون شخص</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name}
              </option>
            ))}
          </select>
          <input
            type="number"
            step="0.01"
            required
            placeholder="المبلغ"
            value={dAmount}
            onChange={(e) => setDAmount(e.target.value)}
            className={inputClass}
          />
          <input
            type="date"
            value={dDate}
            onChange={(e) => setDDate(e.target.value)}
            className={inputClass}
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-sky-600 px-3 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-sky-700"
          >
            <Plus size={16} /> إضافة
          </button>
        </form>
      )}

      {!showDeleted && activeModule === "handovers" && (
        <form
          onSubmit={addHandover}
          className="admin-card grid gap-2.5 p-4 sm:grid-cols-6"
        >
          <select
            value={hRefType}
            onChange={(e) => setHRefType(e.target.value as HandoverRefType)}
            className={inputClass}
          >
            <option value="general">عام</option>
            <option value="custody">عهدة</option>
            <option value="trip">نقلة</option>
            <option value="supplier">مورد</option>
            <option value="customer">عميل</option>
          </select>
          <input
            type="text"
            placeholder="المسلّم"
            value={hDeliveredBy}
            onChange={(e) => setHDeliveredBy(e.target.value)}
            className={inputClass}
          />
          <input
            type="text"
            placeholder="المستلم"
            value={hReceivedBy}
            onChange={(e) => setHReceivedBy(e.target.value)}
            className={inputClass}
          />
          <input
            type="text"
            required
            placeholder="الوصف"
            value={hDesc}
            onChange={(e) => setHDesc(e.target.value)}
            className={inputClass}
          />
          <input
            type="number"
            step="0.01"
            placeholder="المبلغ (اختياري)"
            value={hAmount}
            onChange={(e) => setHAmount(e.target.value)}
            className={inputClass}
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-teal-600 px-3 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-700"
          >
            <Plus size={16} /> إضافة
          </button>
        </form>
      )}

      {/* Data Table */}
      <div className="admin-card overflow-x-auto">
        {loading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-12 animate-pulse rounded-xl bg-slate-100"
              />
            ))}
          </div>
        ) : activeRowCount === 0 ? (
          <p className="py-12 text-center text-sm font-bold text-slate-400">
            {showDeleted
              ? "لا توجد سجلات محذوفة."
              : "لا توجد بيانات مسجلة حتى الآن."}
          </p>
        ) : (
          <table className="min-w-full divide-y divide-slate-200 text-right text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50/95 text-xs font-extrabold text-slate-600 backdrop-blur-sm">
              {activeModule === "cash_receipts" && (
                <tr>
                  <th className="px-4 py-3.5">النوع</th>
                  <th className="px-4 py-3.5">المصدر</th>
                  <th className="px-4 py-3.5">المبلغ</th>
                  <th className="px-4 py-3.5">تاريخ الوصول</th>
                  <th className="px-4 py-3.5">الحالة</th>
                  <th className="px-4 py-3.5">إجراء</th>
                </tr>
              )}
              {activeModule === "trips" && (
                <tr>
                  <th className="px-4 py-3.5">نوع النقلة</th>
                  <th className="px-4 py-3.5">السواق</th>
                  <th className="px-4 py-3.5">النقدي</th>
                  <th className="px-4 py-3.5">الإجمالي</th>
                  <th className="px-4 py-3.5">التاريخ</th>
                  <th className="px-4 py-3.5">إجراء</th>
                </tr>
              )}
              {activeModule === "suppliers" && (
                <tr>
                  <th className="px-4 py-3.5">المورد</th>
                  <th className="px-4 py-3.5">الاتجاه</th>
                  <th className="px-4 py-3.5">المبلغ</th>
                  <th className="px-4 py-3.5">التاريخ</th>
                  <th className="px-4 py-3.5">التسوية</th>
                  <th className="px-4 py-3.5">إجراء</th>
                </tr>
              )}
              {activeModule === "loans" && (
                <tr>
                  <th className="px-4 py-3.5">الشخص</th>
                  <th className="px-4 py-3.5">الاتجاه</th>
                  <th className="px-4 py-3.5">المبلغ</th>
                  <th className="px-4 py-3.5">المتبقي</th>
                  <th className="px-4 py-3.5">الحالة</th>
                  <th className="px-4 py-3.5">إجراء</th>
                </tr>
              )}
              {activeModule === "daily" && (
                <tr>
                  <th className="px-4 py-3.5">البيان</th>
                  <th className="px-4 py-3.5">العامل</th>
                  <th className="px-4 py-3.5">النوع</th>
                  <th className="px-4 py-3.5">المبلغ</th>
                  <th className="px-4 py-3.5">التاريخ</th>
                  <th className="px-4 py-3.5">إجراء</th>
                </tr>
              )}
              {activeModule === "handovers" && (
                <tr>
                  <th className="px-4 py-3.5">النوع</th>
                  <th className="px-4 py-3.5">الوصف</th>
                  <th className="px-4 py-3.5">المستلم</th>
                  <th className="px-4 py-3.5">المبلغ</th>
                  <th className="px-4 py-3.5">الحالة</th>
                  <th className="px-4 py-3.5">إجراء</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeModule === "cash_receipts" &&
                receipts.map((r) => (
                  <tr key={r.id} className="transition hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-bold">
                      {r.type === "custody" ? "عهدة" : "مقبوضات"}
                    </td>
                    <td className="px-4 py-3.5">{r.source_name || "—"}</td>
                    <td className="px-4 py-3.5 font-black text-emerald-700">
                      <NumeralText value={r.amount} currency showUnit />
                    </td>
                    <td className="px-4 py-3.5">{r.received_date}</td>
                    <td className="px-4 py-3.5">
                      {r.is_off_schedule ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700 ring-1 ring-amber-200">
                          <ClockAlert size={13} /> غير معادها
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">في معادها</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() =>
                          void toggleSoftDelete("cash_receipts", r.id, !r.is_deleted)
                        }
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                      >
                        {r.is_deleted ? (
                          <RotateCcw size={16} />
                        ) : (
                          <Trash2 size={16} />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}

              {activeModule === "trips" &&
                trips.map((t) => (
                  <tr key={t.id} className="transition hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-bold">{t.trip_type}</td>
                    <td className="px-4 py-3.5 font-semibold text-slate-700">
                      {t.driver?.full_name || "—"}
                    </td>
                    <td className="px-4 py-3.5 font-black text-orange-700">
                      <NumeralText value={t.cash_amount} currency showUnit />
                    </td>
                    <td className="px-4 py-3.5">
                      {t.total_amount !== null ? (
                        <NumeralText value={t.total_amount} currency showUnit />
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3.5">{t.trip_date}</td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() =>
                          void toggleSoftDelete("trips", t.id, !t.is_deleted)
                        }
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                      >
                        {t.is_deleted ? (
                          <RotateCcw size={16} />
                        ) : (
                          <Trash2 size={16} />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}

              {activeModule === "suppliers" &&
                supplierRows.map((s) => (
                  <tr key={s.id} className="transition hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      {s.supplier_id ? (
                        <Link
                          href={`/admin/suppliers/${s.supplier_id}`}
                          className="inline-flex items-center gap-1 font-extrabold text-blue-700 hover:underline"
                        >
                          {s.supplier?.name || "صفحة المورد"}
                          <ExternalLink size={13} />
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          s.direction === "receivable"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {s.direction === "receivable" ? "لينا" : "علينا"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-black">
                      <NumeralText value={s.amount} currency showUnit />
                    </td>
                    <td className="px-4 py-3.5">{s.tx_date}</td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() =>
                          void toggleSettleSupplier(s.id, s.is_settled)
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                          s.is_settled
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <CheckCircle2 size={13} />
                        {s.is_settled ? "مسدد" : "غير مسدد"}
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() =>
                          void toggleSoftDelete(
                            "supplier_ledger",
                            s.id,
                            !s.is_deleted
                          )
                        }
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                      >
                        {s.is_deleted ? (
                          <RotateCcw size={16} />
                        ) : (
                          <Trash2 size={16} />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}

              {activeModule === "loans" &&
                loans.map((l) => (
                  <tr key={l.id} className="transition hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-bold">
                      {l.contact_name || l.notes || "—"}
                    </td>
                    <td className="px-4 py-3.5">
                      {l.direction === "given" ? "سلّفت" : "استلفت"}
                    </td>
                    <td className="px-4 py-3.5">
                      <NumeralText value={l.amount} currency showUnit />
                    </td>
                    <td className="px-4 py-3.5 font-black text-violet-700">
                      <NumeralText value={l.remaining_amount} currency showUnit />
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold">
                        {l.status === "closed"
                          ? "مغلقة"
                          : l.status === "partial"
                            ? "جزئي"
                            : "مفتوحة"}
                      </span>
                    </td>
                    <td className="flex items-center gap-1 px-4 py-3.5">
                      {!l.is_deleted && l.status !== "closed" && (
                        <button
                          type="button"
                          onClick={() => void recordLoanPayment(l)}
                          title="تسجيل دفعة"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                        >
                          <Banknote size={14} /> سداد
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void toggleSoftDelete("loans", l.id, !l.is_deleted)
                        }
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                      >
                        {l.is_deleted ? (
                          <RotateCcw size={16} />
                        ) : (
                          <Trash2 size={16} />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}

              {activeModule === "daily" &&
                dailyRows.map((d) => (
                  <tr key={d.id} className="transition hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-bold">{d.title}</td>
                    <td className="px-4 py-3.5">{d.contact?.full_name || "—"}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          d.direction === "in"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {d.direction === "in" ? "داخل" : "خارج"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-black">
                      <NumeralText value={d.amount} currency showUnit />
                    </td>
                    <td className="px-4 py-3.5">{d.log_date}</td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() =>
                          void toggleSoftDelete("daily_logs", d.id, !d.is_deleted)
                        }
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                      >
                        {d.is_deleted ? (
                          <RotateCcw size={16} />
                        ) : (
                          <Trash2 size={16} />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}

              {activeModule === "handovers" &&
                handovers.map((h) => (
                  <tr key={h.id} className="transition hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-bold">{h.reference_type}</td>
                    <td className="px-4 py-3.5">{h.description}</td>
                    <td className="px-4 py-3.5">
                      {h.received_by || h.delivered_by || "—"}
                    </td>
                    <td className="px-4 py-3.5">
                      {h.amount !== null ? (
                        <NumeralText value={h.amount} currency showUnit />
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => void toggleHandoverStatus(h)}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                          h.status === "confirmed"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {h.status === "confirmed" ? "مؤكد" : "معلق"}
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() =>
                          void toggleSoftDelete("handovers", h.id, !h.is_deleted)
                        }
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                      >
                        {h.is_deleted ? (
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
    </div>
  );
}
