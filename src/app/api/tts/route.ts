import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { synthesizeEgyptianSpeech } from "@/lib/server/geminiTts";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";

    if (!token) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const geminiApiKey = process.env.GEMINI_API_KEY;

    if (!supabaseUrl || !supabaseAnonKey || !geminiApiKey) {
      return NextResponse.json(
        { error: "إعدادات السيرفر غير مكتملة" },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json({ error: "جلسة غير صالحة" }, { status: 401 });
    }

    const body = (await req.json().catch(() => null)) as { text?: string } | null;
    const text = String(body?.text ?? "").trim().slice(0, 400);
    if (!text) {
      return NextResponse.json({ error: "النص فارغ" }, { status: 400 });
    }

    const audioBase64 = await synthesizeEgyptianSpeech(text, geminiApiKey);
    if (!audioBase64) {
      return NextResponse.json(
        { error: "تعذر توليد الصوت حالياً", audio_base64: null },
        { status: 502 }
      );
    }

    return NextResponse.json({ audio_base64: audioBase64 }, { status: 200 });
  } catch (err) {
    console.error("TTS route error:", err);
    return NextResponse.json({ audio_base64: null }, { status: 500 });
  }
}
