import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { synthesizeEgyptianSpeech } from "@/lib/server/geminiTts";

export const runtime = "nodejs";

const VoiceResultSchema = z.object({
  intent: z.enum([
    "cash_receipt",
    "loan",
    "trip",
    "daily_log",
    "supplier_ledger",
    "handover",
    "unknown",
  ]),
  confidence: z.number().min(0).max(1).catch(0),
  raw_transcript: z.string().catch(""),
  data: z.record(z.unknown()).catch({}),
  missing_fields: z.array(z.string()).catch([]),
  confirmation_speech: z
    .string()
    .catch("مفهمتش أوي، ممكن تقولها تاني بالراحة؟"),
  follow_up_question_ar: z.string().nullable().catch(null),
  audio_base64: z.string().nullable().catch(null),
});

function unknownFallback(transcript = "") {
  return {
    intent: "unknown" as const,
    confidence: 0,
    raw_transcript: transcript,
    data: {},
    missing_fields: [],
    confirmation_speech: "مفهمتش أوي، ممكن تقولها تاني بالراحة؟",
    follow_up_question_ar: null,
    audio_base64: null,
  };
}

function buildSystemPrompt(
  currentDate: string,
  contactsJson: string,
  suppliersJson: string,
  pendingDraftJson: string | null
): string {
  return `أنت مساعد صوتي ذكي جداً ومصري أصيل متخصص في فهم **اللهجة المصرية العامية الدارجة (الصعيدي، الفلاحي، القاهري)** لرجل كبير في السن لا يقرأ ولا يكتب، يدير عُهد ونقلات وموردين وسُلف ويومية.

تاريخ اليوم المحلي هو: ${currentDate} (استخدمه لحساب: "النهاردة" = ${currentDate}، "امبارح" = يوم قبل، "أول امبارح" = يومين قبل، بصيغة YYYY-MM-DD).

قائمة الأشخاص (سواقين/عمال) الحالية في النظام (استخدمها لتصحيح الأسماء المسموعة خطأ):
${contactsJson}

قائمة الموردين الحالية في النظام (استخدمها لتصحيح الأسماء المسموعة خطأ):
${suppliersJson}

${pendingDraftJson ? `ملاحظة مهمة: توجد مسودة سابقة غير مكتملة ينتظر المستخدم إكمالها بالصوت:\n${pendingDraftJson}\nادمج المعلومات الجديدة التي قالها المستخدم الآن مع هذه المسودة ولا تفقد الحقول السابقة.` : ""}

### قاموس اللهجة المصرية والأرقام العامية (مهم جداً):
- أرقام بالعامية المصرية:
  - "نص باكو" / "خمسمية" = 500
  - "باكو" / "ألف" = 1000
  - "باكوين" / "ألفين" = 2000
  - "تلت باكو" / "تلت تلاف" / "3 باكو" = 3000
  - "ربع تلاف" / "أربع تلاف" = 4000
  - "خمستلاف" / "5 باكو" = 5000
  - "ألف ونص" = 1500 | "ميتين" = 200 | "تلتماية" / "تلتمية" = 300 | "ربعمية" = 400 | "ستمية" = 600 | "سبعمية" = 700 | "تمنمية" = 800 | "تسعمية" = 900
  - "مية وخمسين" = 150 | "ستمية وخمسين" = 650
- تعبيرات العمليات:
  - "جتلي / وصلتني / قبضت / أخدت / مسكت / في إيدي / استلمت فلوس" → cash_receipt (custody لو قال عهدة، وإلا cash_received)
  - "متأخرة / مش في معادها / جت بدري / عن امبارح / فات معادها" → cash_receipt (manual_off_schedule=true أو expected_date)
  - "نقلة / رد / مشوار / شحنة / عربية رمل / زلط / سن / أسمنت / طوب / جبس" → trip
  - "عليا لـ / علينا لـ / ليه عليا / ليه عندي / حسابه عندي" → supplier_ledger (direction="payable")
  - "ليا عند / لينا عند / عليه لينا / عنده لينا" → supplier_ledger (direction="receivable")
  - "سلّفت / اديته سلفة / أخد مني سلفة / مشيتله سلفة" → loan (direction="given")
  - "استلفت / أخدت سلفة من / اداني سلفة" → loan (direction="taken")
  - "يومية / مصروف / دفعنا / صرفت / غدا العمال / جاز / بنزين / صيانة / شاي / أنفار" → daily_log (direction="out")
  - "إيراد / دخل / بعنا / كسبنا" → daily_log (direction="in")
  - "سلّمت / وديت لـ / بعتت مع / وصلت لـ" (خصوصاً تسليم عهدة أو أوراق أو فلوس) → handover

مطلوب منك إرجاع كائن JSON **فقط** (بدون أي markdown أو نص إضافي) يطابق البنية التالية بدقة:
{
  "intent": "cash_receipt | loan | trip | daily_log | supplier_ledger | handover | unknown",
  "confidence": 0.0,
  "raw_transcript": "النص الحرفي لما قاله المستخدم بالمصري",
  "data": { ... },
  "missing_fields": [],
  "confirmation_speech": "جملة قصيرة جداً ودافية بالعامية المصرية البسيطة، تنطق الأرقام بالكلمات المصرية العادية وتنتهي بسؤال تأكيد بسيط، مثل: تمام يا حاج، سجلت نقلة رمل مع محمد سيد بـ ستمية وخمسين جنيه نقدي. صح كده؟ دوس الأخضر عشان نحفظ.",
  "follow_up_question_ar": null,
  "audio_base64": null
}

تفاصيل الحقول حسب الـ intent:
1. "cash_receipt":
   - data.type: "custody" أو "cash_received"
   - data.amount: number
   - data.source_name: اسم الشخص أو الجهة إن وُجد (أو null)
   - data.received_date: YYYY-MM-DD (الافتراضي ${currentDate})
   - data.expected_date: YYYY-MM-DD أو null
   - data.manual_off_schedule: boolean
   - data.notes: نص اختياري

2. "loan":
   - data.direction: "given" أو "taken"
   - data.person_name: اسم الشخص
   - data.amount: number
   - data.loan_date: YYYY-MM-DD (الافتراضي ${currentDate})
   - data.notes: نص اختياري

3. "trip":
   - data.trip_type: نوع النقلة (مثل "رمل"، "زلط"، "سن"، "أسمنت"، "طوب")
   - data.driver_name: اسم السواق إن وُجد (أو null)
   - data.cash_amount: number
   - data.total_amount: number أو null
   - data.trip_date: YYYY-MM-DD (الافتراضي ${currentDate})
   - data.notes: نص اختياري

4. "daily_log":
   - data.direction: "out" أو "in"
   - data.title: وصف مختصر بالعامية
   - data.person_name: اسم العامل/السواق إن وُجد (أو null)
   - data.amount: number
   - data.log_date: YYYY-MM-DD (الافتراضي ${currentDate})
   - data.notes: نص اختياري

5. "supplier_ledger":
   - data.supplier_name: اسم المورد أو الشركة
   - data.direction: "payable" (علينا للمورد) أو "receivable" (لينا عند المورد)
   - data.amount: number
   - data.tx_date: YYYY-MM-DD (الافتراضي ${currentDate})
   - data.notes: نص اختياري

6. "handover":
   - data.reference_type: "custody" | "trip" | "supplier" | "customer" | "general"
   - data.delivered_by: من سلّم أو null
   - data.received_by: من استلم أو null
   - data.description: وصف مختصر
   - data.amount: number أو null

قواعد مهمة جداً:
- اكتب \`confirmation_speech\` و \`follow_up_question_ar\` بالعامية المصرية القريبة للقلب فقط — ممنوع الفصحى تماماً (ممنوع "تم تسجيل"، "يرجى"، "الرجاء"، "المبلغ المستحق").
- استخدم كلمات مصرية سهلة زي: "تمام"، "سجلتلك"، "بـ"، "صح كده؟"، "دوس الأخضر"، "المبلغ كام؟ قول الرقم بس".
- لو في حقل أساسي ناقص (مثل المبلغ، أو اسم الشخص في السلفة، أو اسم المورد)، ضعه في \`missing_fields\` واكتب سؤال مصري قصير في \`follow_up_question_ar\`.
- فقط لو الصوت فاضي تماماً أو دوشة من غير كلام مفهوم، اجعل intent = "unknown" وconfirmation_speech = "مسمعتش كويس، ممكن تقولها تاني بالراحة؟".`;
}

function extractJsonString(rawText: string): string {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export async function POST(req: NextRequest) {
  try {
    // 1. Verify Supabase JWT / Session
    const authHeader = req.headers.get("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";

    if (!token) {
      return NextResponse.json(
        { error: "غير مصرح — يرجى تسجيل الدخول أولاً" },
        { status: 401 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.json(
        { error: "إعدادات Supabase غير مكتملة على السيرفر" },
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
      return NextResponse.json(
        { error: "جلسة الدخول منتهية أو غير صالحة" },
        { status: 401 }
      );
    }

    // 2. Check server-only Gemini credentials
    const geminiApiKey = process.env.GEMINI_API_KEY;
    const configuredModel = process.env.GEMINI_MODEL || "gemini-3-flash-preview";

    if (!geminiApiKey) {
      return NextResponse.json(
        { error: "مفتاح GEMINI_API_KEY غير مضبوط على السيرفر" },
        { status: 500 }
      );
    }

    // 3. Parse multipart/form-data
    const formData = await req.formData();
    const audioFile = formData.get("audio");
    const mimeTypeRaw = String(formData.get("mimeType") ?? "audio/webm");
    const currentDate = String(
      formData.get("currentDate") ?? new Date().toISOString().slice(0, 10)
    );
    const contactsJson = String(formData.get("contacts") ?? "[]");
    const suppliersJson = String(formData.get("suppliers") ?? "[]");
    const pendingDraftRaw = formData.get("pendingDraft");
    const pendingDraftJson = pendingDraftRaw ? String(pendingDraftRaw) : null;

    if (!audioFile || !(audioFile instanceof Blob) || audioFile.size === 0) {
      return NextResponse.json(
        { error: "لم يصل أي تسجيل صوتي" },
        { status: 400 }
      );
    }

    const cleanMimeType = mimeTypeRaw.split(";")[0].trim() || "audio/webm";
    const audioBuffer = Buffer.from(await audioFile.arrayBuffer());
    const audioBase64 = audioBuffer.toString("base64");

    const systemPrompt = buildSystemPrompt(
      currentDate,
      contactsJson,
      suppliersJson,
      pendingDraftJson
    );

    // 4. Call Gemini with automatic model fallback so a 404/503 never silently breaks voice
    const modelsToTry = Array.from(
      new Set([
        configuredModel,
        "gemini-3-flash-preview",
        "gemini-3.1-flash-lite-preview",
        "gemini-3.8-flash",
      ])
    );

    let rawOutput = "";
    let lastErrorStatus = 0;
    let lastErrorText = "";

    for (const model of modelsToTry) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;

      try {
        const geminiRes = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemPrompt }],
            },
            contents: [
              {
                role: "user",
                parts: [
                  {
                    inlineData: {
                      mimeType: cleanMimeType,
                      data: audioBase64,
                    },
                  },
                  {
                    text: "اسمع التسجيل الصوتي باللهجة المصرية كويس وارجع الـ JSON المطلوب فقط.",
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: "application/json",
            },
          }),
        });

        if (!geminiRes.ok) {
          lastErrorStatus = geminiRes.status;
          lastErrorText = await geminiRes.text().catch(() => "");
          console.error(`Gemini API error (${model}):`, geminiRes.status, lastErrorText.slice(0, 300));
          continue;
        }

        const geminiPayload = (await geminiRes.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{ text?: string }>;
            };
          }>;
        };

        rawOutput =
          geminiPayload.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
        if (rawOutput) break;
      } catch (err) {
        console.error(`Gemini fetch exception (${model}):`, err);
      }
    }

    if (!rawOutput) {
      if (lastErrorStatus > 0) {
        return NextResponse.json(
          {
            error: `الخدمة الصوتية مشغولة حالياً (${lastErrorStatus})، جرب تاني بعد ثواني`,
          },
          { status: 502 }
        );
      }
      return NextResponse.json(unknownFallback(), { status: 200 });
    }

    let parsedObj: unknown;
    try {
      parsedObj = JSON.parse(extractJsonString(rawOutput));
    } catch {
      console.warn("Failed to parse Gemini JSON:", rawOutput);
      return NextResponse.json(unknownFallback(rawOutput), { status: 200 });
    }

    const validated = VoiceResultSchema.safeParse(parsedObj);
    if (!validated.success) {
      return NextResponse.json(unknownFallback(), { status: 200 });
    }

    const result = validated.data;

    // 5. Generate authentic Egyptian Arabic spoken audio on the server
    const speechToSynthesize =
      result.follow_up_question_ar && result.missing_fields.length > 0
        ? result.follow_up_question_ar
        : result.confirmation_speech;

    if (speechToSynthesize) {
      const ttsAudio = await synthesizeEgyptianSpeech(
        speechToSynthesize,
        geminiApiKey
      );
      if (ttsAudio) {
        result.audio_base64 = ttsAudio;
      }
    }

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    console.error("parse-voice route error:", err);
    return NextResponse.json(
      { error: "حصلت مشكلة في تحليل الصوت، جرب تاني" },
      { status: 500 }
    );
  }
}
