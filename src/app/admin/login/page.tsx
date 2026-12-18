"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, ArrowRight, Loader2, Sparkles } from "lucide-react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function AdminLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const supabase = getSupabaseClient();
    if (!supabase) {
      setError(
        "يرجى ضبط NEXT_PUBLIC_SUPABASE_URL و NEXT_PUBLIC_SUPABASE_ANON_KEY أولاً في ملف .env.local"
      );
      return;
    }

    setLoading(true);
    try {
      if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpError) {
          if (signUpError.message.toLowerCase().includes("already registered")) {
            setError("هذا البريد مسجل بالفعل — جرّب تسجيل الدخول");
          } else if (signUpError.message.toLowerCase().includes("password")) {
            setError("كلمة المرور يجب أن تكون 6 أحرف على الأقل");
          } else {
            setError(`تعذر إنشاء الحساب: ${signUpError.message}`);
          }
          return;
        }
        if (data.session) {
          router.push("/admin");
          return;
        }
        setSuccess(
          "تم إنشاء حساب الإدارة بنجاح! افحص بريدك الإلكتروني لتأكيد الحساب ثم سجّل الدخول (أو فعّل Auto Confirm من لوحة Supabase)."
        );
        setMode("login");
        return;
      }

      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) {
        if (authError.message.toLowerCase().includes("email not confirmed")) {
          setError(
            "الحساب غير مؤكد بعد — افتح رابط التأكيد في إيميلك أو أكّده من لوحة Supabase"
          );
        } else {
          setError("بيانات الدخول غير صحيحة، تأكد من البريد وكلمة المرور");
        }
        return;
      }
      router.push("/admin");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F2EFE9] px-4 py-10">
      <div className="w-full max-w-md overflow-hidden rounded-[32px] bg-white shadow-[0_24px_60px_-24px_rgba(15,23,42,0.22)] ring-1 ring-slate-200/80">
        {/* Deep Emerald Brand Header */}
        <div className="masthead-emerald px-7 pb-8 pt-6 text-white">
          <div className="flex items-center justify-between">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-emerald-200 ring-1 ring-white/20">
              <Sparkles size={22} />
            </div>
            <Link
              href="/"
              aria-label="رجوع"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/12 text-white ring-1 ring-white/20 transition hover:bg-white/22"
            >
              <ArrowRight size={20} />
            </Link>
          </div>
          <div className="mt-6 flex items-center gap-2.5">
            <Lock size={20} className="text-emerald-300" />
            <h1 className="text-2xl font-black">بوابة الإدارة</h1>
          </div>
          <p className="mt-1 text-xs font-medium text-emerald-100/80">
            يتم تسجيل الدخول مرة واحدة فقط على هذا المتصفح، وبعدها الوالد
            بيستخدم التطبيق بالصوت مباشرة.
          </p>
        </div>

        {/* Form Body */}
        <div className="p-7">
          {!isSupabaseConfigured && (
            <div className="mb-4 rounded-xl bg-amber-50 p-3 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
              تنبيه: لم يتم ضبط متغيرات Supabase في <code>.env.local</code> بعد.
            </div>
          )}

          <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-[#F2EFE9] p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
                setSuccess(null);
              }}
              className={`rounded-xl py-2.5 text-sm font-extrabold transition ${
                mode === "login"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              تسجيل الدخول
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
                setSuccess(null);
              }}
              className={`rounded-xl py-2.5 text-sm font-extrabold transition ${
                mode === "signup"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              إنشاء حساب جديد
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-extrabold text-slate-600">
                البريد الإلكتروني
              </label>
              <input
                type="email"
                required
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-left text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-extrabold text-slate-600">
                كلمة المرور
              </label>
              <input
                type="password"
                required
                minLength={mode === "signup" ? 6 : undefined}
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "6 أحرف على الأقل" : "••••••••"}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-left text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-700 ring-1 ring-red-100">
                {error}
              </p>
            )}

            {success && (
              <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200">
                {success}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0B3B2E] py-3.5 text-base font-extrabold text-white shadow-md transition hover:bg-[#0F4C3A] disabled:opacity-60"
            >
              {loading && <Loader2 size={18} className="animate-spin" />}
              {mode === "signup" ? "إنشاء حساب الإدارة" : "دخول"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
