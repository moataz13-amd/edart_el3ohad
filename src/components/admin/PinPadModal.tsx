"use client";

import React, { useEffect, useState } from "react";
import { Delete, Lock, X } from "lucide-react";
import { hashPin, verifyPin } from "@/lib/utils/pinHash";
import { soundEffects } from "@/lib/services/soundEffects";
import { useApp } from "@/components/providers/AppProvider";
import { getSupabaseClient } from "@/lib/supabase/client";

interface PinPadModalProps {
  open: boolean;
  onSuccess: () => void;
  onCancel: () => void;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

export function PinPadModal({ open, onSuccess, onCancel }: PinPadModalProps) {
  const { settings, user, refreshSettings } = useApp();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const hasSavedPin = Boolean(settings?.admin_pin_hash);

  useEffect(() => {
    if (open) {
      setPin("");
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const handleComplete = async (entered: string) => {
    setChecking(true);
    setError(null);
    try {
      // If no PIN set yet, accept 1234 or allow setting it immediately on first open
      if (!hasSavedPin) {
        const supabase = getSupabaseClient();
        if (supabase && user) {
          const pinHash = await hashPin(entered);
          await supabase.from("app_settings").upsert(
            {
              user_id: user.id,
              admin_pin_hash: pinHash,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" }
          );
          await refreshSettings();
        }
        soundEffects.playSaveSuccess();
        onSuccess();
        return;
      }

      const ok = await verifyPin(entered, settings?.admin_pin_hash);
      if (ok) {
        soundEffects.playSaveSuccess();
        onSuccess();
      } else {
        soundEffects.playError();
        setError("الرقم السري غير صحيح");
        setPin("");
      }
    } finally {
      setChecking(false);
    }
  };

  const handleKey = (key: string) => {
    if (checking || !key) return;
    soundEffects.playTap();
    setError(null);

    if (key === "del") {
      setPin((prev) => prev.slice(0, -1));
      return;
    }

    if (pin.length >= 4) return;
    const next = pin + key;
    setPin(next);
    if (next.length === 4) {
      void handleComplete(next);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xs rounded-[32px] bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-800">
            <Lock size={20} strokeWidth={2.4} />
            <h2 className="text-base font-extrabold">
              {hasSavedPin ? "دخول الإدارة" : "أنشئ رقم سري (4 أرقام)"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="إغلاق"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600"
          >
            <X size={20} />
          </button>
        </div>

        {/* 4 PIN dots */}
        <div className="my-5 flex items-center justify-center gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={`h-4 w-4 rounded-full transition-all ${
                idx < pin.length
                  ? "scale-110 bg-slate-900"
                  : "bg-slate-200"
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="mb-3 text-center text-sm font-bold text-red-600">
            {error}
          </p>
        )}

        {/* Numeric keypad (LTR order for natural digits) */}
        <div className="grid grid-cols-3 gap-3" dir="ltr">
          {KEYS.map((key, idx) =>
            key === "" ? (
              <div key={idx} />
            ) : (
              <button
                key={key}
                type="button"
                disabled={checking}
                onClick={() => handleKey(key)}
                className="flex h-16 items-center justify-center rounded-2xl bg-slate-50 text-2xl font-black text-slate-900 transition hover:bg-slate-100 active:scale-95"
              >
                {key === "del" ? <Delete size={24} /> : key}
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}
