"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Languages, LogOut, Check } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { getSupabaseClient } from "@/lib/supabase/client";
import { hashPin } from "@/lib/utils/pinHash";

export function SettingsPanel() {
  const router = useRouter();
  const { user, numeralSystem, setNumeralSystem, refreshSettings } = useApp();
  const [newPin, setNewPin] = useState("");
  const [pinSaved, setPinSaved] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [savingPin, setSavingPin] = useState(false);

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setPinSaved(false);
    if (!/^\d{4}$/.test(newPin)) {
      setPinError("الرقم السري يجب أن يكون 4 أرقام بالضبط");
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    setSavingPin(true);
    try {
      const hashed = await hashPin(newPin);
      const { error } = await supabase.from("app_settings").upsert(
        {
          user_id: user.id,
          admin_pin_hash: hashed,
          numeral_system: numeralSystem,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );
      if (error) throw error;
      await refreshSettings();
      setNewPin("");
      setPinSaved(true);
    } catch {
      setPinError("تعذر حفظ الرقم السري");
    } finally {
      setSavingPin(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    router.push("/admin/login");
  };

  return (
    <div className="grid gap-5 md:grid-cols-2">
      {/* Numeral System Toggle */}
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="mb-3 flex items-center gap-2 text-slate-800">
          <Languages size={20} />
          <h3 className="text-base font-extrabold">شكل الأرقام</h3>
        </div>
        <p className="mb-4 text-xs text-slate-500">
          اختر شكل الأرقام المعروضة في شاشات الوالد والإدارة.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void setNumeralSystem("western")}
            className={`rounded-xl border-2 px-4 py-3 text-center font-bold transition ${
              numeralSystem === "western"
                ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            <div className="text-xl font-black tabular-nums">1234</div>
            <div className="text-xs">غربية (0-9)</div>
          </button>
          <button
            type="button"
            onClick={() => void setNumeralSystem("eastern")}
            className={`rounded-xl border-2 px-4 py-3 text-center font-bold transition ${
              numeralSystem === "eastern"
                ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            <div className="text-xl font-black tabular-nums">١٢٣٤</div>
            <div className="text-xs">عربية (٠-٩)</div>
          </button>
        </div>
      </div>

      {/* Change 4-digit Admin PIN */}
      <form
        onSubmit={handleSavePin}
        className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200"
      >
        <div className="mb-3 flex items-center gap-2 text-slate-800">
          <KeyRound size={20} />
          <h3 className="text-base font-extrabold">تغيير الرقم السري (4 أرقام)</h3>
        </div>
        <div className="flex gap-2">
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
            placeholder="مثال: 1234"
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-center text-lg font-bold tracking-widest focus:border-emerald-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={savingPin}
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            حفظ
          </button>
        </div>
        {pinError && <p className="mt-2 text-xs font-bold text-red-600">{pinError}</p>}
        {pinSaved && (
          <p className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
            <Check size={14} /> تم تحديث الرقم السري بنجاح
          </p>
        )}
      </form>

      {/* Account & Sign Out */}
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 md:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-extrabold text-slate-800">الحساب الحالي</h3>
            <p className="text-sm text-slate-500">{user?.email ?? "غير مسجل"}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-2 rounded-xl bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700 ring-1 ring-red-200 hover:bg-red-100"
          >
            <LogOut size={16} /> تسجيل الخروج
          </button>
        </div>
      </div>
    </div>
  );
}
