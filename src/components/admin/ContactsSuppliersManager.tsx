"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Trash2,
  MessageCircle,
  ExternalLink,
  Search,
  Phone,
  Truck,
  Handshake,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { getSupabaseClient } from "@/lib/supabase/client";
import { AvatarUploader } from "@/components/admin/AvatarUploader";
import { NumeralText } from "@/components/shared/NumeralText";
import type {
  ContactRole,
  SupplierBalanceView,
  SupplierLedgerEntry,
} from "@/lib/types/database";
import {
  buildSupplierStatementText,
  shareTextReport,
} from "@/lib/utils/shareReport";

export function ContactsSuppliersManager() {
  const {
    user,
    contacts,
    suppliers,
    refreshDirectory,
    numeralSystem,
    dataVersion,
  } = useApp();

  const [subTab, setSubTab] = useState<"contacts" | "suppliers">("contacts");
  const [search, setSearch] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactRole, setContactRole] = useState<ContactRole>("driver");
  const [addingContact, setAddingContact] = useState(false);

  const [supplierName, setSupplierName] = useState("");
  const [supplierPhone, setSupplierPhone] = useState("");
  const [supplierNotes, setSupplierNotes] = useState("");
  const [addingSupplier, setAddingSupplier] = useState(false);

  const [balances, setBalances] = useState<Record<string, SupplierBalanceView>>({});

  const loadBalances = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    const { data } = await supabase.from("v_supplier_balances").select("*");
    const map: Record<string, SupplierBalanceView> = {};
    for (const row of (data ?? []) as SupplierBalanceView[]) {
      map[row.supplier_id] = row;
    }
    setBalances(map);
  }, [user]);

  useEffect(() => {
    void loadBalances();
  }, [loadBalances, dataVersion, suppliers.length]);

  const addContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !user || !contactName.trim()) return;
    setAddingContact(true);
    try {
      await supabase.from("contacts").insert({
        user_id: user.id,
        full_name: contactName.trim(),
        phone: contactPhone.trim() || null,
        role: contactRole,
      });
      setContactName("");
      setContactPhone("");
      await refreshDirectory();
    } finally {
      setAddingContact(false);
    }
  };

  const updateContactAvatar = async (id: string, path: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase.from("contacts").update({ avatar_url: path }).eq("id", id);
    await refreshDirectory();
  };

  const deleteContact = async (id: string) => {
    const supabase = getSupabaseClient();
    if (!supabase || !confirm("حذف هذا الشخص؟")) return;
    await supabase.from("contacts").delete().eq("id", id);
    await refreshDirectory();
  };

  const addSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !user || !supplierName.trim()) return;
    setAddingSupplier(true);
    try {
      await supabase.from("suppliers").insert({
        user_id: user.id,
        name: supplierName.trim(),
        phone: supplierPhone.trim() || null,
        notes: supplierNotes.trim() || null,
      });
      setSupplierName("");
      setSupplierPhone("");
      setSupplierNotes("");
      await refreshDirectory();
    } finally {
      setAddingSupplier(false);
    }
  };

  const updateSupplierAvatar = async (id: string, path: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase.from("suppliers").update({ avatar_url: path }).eq("id", id);
    await refreshDirectory();
  };

  const deleteSupplier = async (id: string) => {
    const supabase = getSupabaseClient();
    if (!supabase || !confirm("حذف هذا المورد وكل حركاته؟")) return;
    await supabase.from("suppliers").delete().eq("id", id);
    await refreshDirectory();
  };

  const shareSupplierStatement = async (supplierId: string) => {
    const supabase = getSupabaseClient();
    const bal = balances[supplierId];
    if (!supabase || !bal) return;
    const { data } = await supabase
      .from("supplier_ledger")
      .select("*")
      .eq("supplier_id", supplierId)
      .eq("is_deleted", false)
      .order("tx_date", { ascending: false })
      .limit(15);

    const text = buildSupplierStatementText(
      bal,
      (data ?? []) as SupplierLedgerEntry[],
      numeralSystem
    );
    await shareTextReport(`كشف حساب ${bal.name}`, text);
  };

  const roleBadge = (role: ContactRole) => {
    if (role === "driver") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-700">
          <Truck size={11} /> سواق
        </span>
      );
    }
    if (role === "worker") {
      return (
        <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700">
          عامل
        </span>
      );
    }
    return (
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
        آخر
      </span>
    );
  };

  const q = search.trim().toLowerCase();
  const filteredContacts = q
    ? contacts.filter(
        (c) =>
          c.full_name.toLowerCase().includes(q) ||
          (c.phone ?? "").includes(q)
      )
    : contacts;
  const filteredSuppliers = q
    ? suppliers.filter(
        (s) =>
          s.name.toLowerCase().includes(q) || (s.phone ?? "").includes(q)
      )
    : suppliers;

  return (
    <div className="space-y-5">
      {/* Sub-tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl bg-slate-100/90 p-1 ring-1 ring-slate-200/70">
          <button
            type="button"
            onClick={() => setSubTab("contacts")}
            className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
              subTab === "contacts"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            السواقين والعمال ({contacts.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("suppliers")}
            className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
              subTab === "suppliers"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            الموردين ({suppliers.length})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            size={16}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو الهاتف..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-3 pr-9 text-sm focus:border-slate-400 focus:outline-none"
          />
        </div>
      </div>

      {subTab === "contacts" ? (
        <div className="space-y-4">
          <form
            onSubmit={addContact}
            className="admin-card grid gap-3 p-4 sm:grid-cols-4"
          >
            <input
              type="text"
              required
              placeholder="اسم السواق / العامل"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
            />
            <input
              type="tel"
              placeholder="رقم الهاتف (اختياري)"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
            />
            <select
              value={contactRole}
              onChange={(e) => setContactRole(e.target.value as ContactRole)}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-bold focus:border-orange-500 focus:bg-white focus:outline-none"
            >
              <option value="driver">سواق</option>
              <option value="worker">عامل</option>
              <option value="other">آخر</option>
            </select>
            <button
              type="submit"
              disabled={addingContact}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-orange-700 disabled:opacity-60"
            >
              <Plus size={16} /> إضافة شخص
            </button>
          </form>

          {filteredContacts.length === 0 ? (
            <div className="admin-card p-10 text-center text-sm font-bold text-slate-400">
              لا يوجد سواقين أو عمال مطابقين.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredContacts.map((c) => (
                <div
                  key={c.id}
                  className="admin-card flex items-center justify-between gap-3 p-4 transition hover:shadow-md"
                >
                  <div className="flex items-center gap-3">
                    <AvatarUploader
                      currentPath={c.avatar_url}
                      name={c.full_name}
                      onUploaded={(path) => void updateContactAvatar(c.id, path)}
                    />
                    <div>
                      <p className="font-extrabold text-slate-900">{c.full_name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        {roleBadge(c.role)}
                        {c.phone && (
                          <a
                            href={`tel:${c.phone}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
                          >
                            <Phone size={11} /> {c.phone}
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteContact(c.id)}
                    className="rounded-xl p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={addSupplier}
            className="admin-card grid gap-3 p-4 sm:grid-cols-4"
          >
            <input
              type="text"
              required
              placeholder="اسم المورد / الشركة"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <input
              type="tel"
              placeholder="رقم الهاتف"
              value={supplierPhone}
              onChange={(e) => setSupplierPhone(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <input
              type="text"
              placeholder="ملاحظات"
              value={supplierNotes}
              onChange={(e) => setSupplierNotes(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={addingSupplier}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
            >
              <Plus size={16} /> إضافة مورد
            </button>
          </form>

          {filteredSuppliers.length === 0 ? (
            <div className="admin-card flex flex-col items-center gap-2 p-10 text-center text-sm font-bold text-slate-400">
              <Handshake size={32} className="text-slate-300" />
              لا يوجد موردين مطابقين.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {filteredSuppliers.map((s) => {
                const bal = balances[s.id];
                const net = Number(bal?.unsettled_net_balance ?? 0);
                return (
                  <div
                    key={s.id}
                    className="admin-card flex flex-col gap-3.5 p-5 transition hover:shadow-md"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <AvatarUploader
                          currentPath={s.avatar_url}
                          name={s.name}
                          onUploaded={(path) =>
                            void updateSupplierAvatar(s.id, path)
                          }
                        />
                        <div>
                          <Link
                            href={`/admin/suppliers/${s.id}`}
                            className="text-base font-black text-slate-900 transition hover:text-blue-700"
                          >
                            {s.name}
                          </Link>
                          <p className="text-xs font-medium text-slate-500">
                            {s.phone || "بدون هاتف"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteSupplier(s.id)}
                        className="rounded-xl p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-center text-xs ring-1 ring-slate-100">
                      <div>
                        <div className="font-semibold text-slate-500">لينا</div>
                        <NumeralText
                          value={bal?.total_receivable ?? 0}
                          currency
                          className="mt-0.5 block text-sm font-black text-emerald-700"
                        />
                      </div>
                      <div>
                        <div className="font-semibold text-slate-500">علينا</div>
                        <NumeralText
                          value={bal?.total_payable ?? 0}
                          currency
                          className="mt-0.5 block text-sm font-black text-red-700"
                        />
                      </div>
                      <div>
                        <div className="font-semibold text-slate-500">
                          {net > 0 ? "صافي لينا" : net < 0 ? "صافي علينا" : "الصافي"}
                        </div>
                        <NumeralText
                          value={Math.abs(net)}
                          currency
                          className={`mt-0.5 block text-sm font-black ${
                            net > 0
                              ? "text-emerald-700"
                              : net < 0
                                ? "text-red-700"
                                : "text-slate-600"
                          }`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        href={`/admin/suppliers/${s.id}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700"
                      >
                        <ExternalLink size={14} /> فتح صفحة المورد
                      </Link>
                      <button
                        type="button"
                        onClick={() => void shareSupplierStatement(s.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-100"
                      >
                        <MessageCircle size={14} /> كشف واتساب
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
