/**
 * Server-only Egyptian Arabic TTS helper using Gemini TTS models.
 * Returns a browser-ready `data:audio/wav;base64,...` data URL, or null on failure.
 */

function pcm16ToWavBase64(pcmBase64: string, sampleRate = 24000, channels = 1): string {
  const pcm = Buffer.from(pcmBase64, "base64");
  const byteRate = sampleRate * channels * 2;
  const blockAlign = channels * 2;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // Audio format = PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34); // Bits per sample
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]).toString("base64");
}

function parseSampleRate(mimeType: string): number {
  const match = mimeType.match(/rate=(\d+)/i);
  return match?.[1] ? Number(match[1]) : 24000;
}

export async function synthesizeEgyptianSpeech(
  text: string,
  apiKey: string,
  voiceName = "Charon"
): Promise<string | null> {
  const cleanText = text.trim();
  if (!cleanText || !apiKey) return null;

  const primaryModel = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts";
  const modelsToTry = Array.from(
    new Set([primaryModel, "gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview"])
  );

  // Explicit Egyptian dialect speaking direction
  const ttsPrompt = `انطق الجملة التالية فقط باللهجة المصرية العامية القاهرية الطبيعية الدافية والهادية والواضحة، وبسرعة متوسطة مريحة لرجل كبير في السن (بدون إضافة أي كلمات من عندك وبدون فصحى):\n${cleanText}`;

  for (const model of modelsToTry) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: ttsPrompt }],
            },
          ],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName,
                },
              },
            },
          },
        }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        console.warn(`Gemini TTS (${model}) error:`, res.status, errText.slice(0, 200));
        continue;
      }

      const payload = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { mimeType?: string; data?: string };
            }>;
          };
        }>;
      };

      const inline = payload.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inline?.data) continue;

      const mime = (inline.mimeType || "audio/wav").toLowerCase();
      if (mime.includes("l16") || mime.includes("pcm")) {
        const wavB64 = pcm16ToWavBase64(inline.data, parseSampleRate(mime), 1);
        return `data:audio/wav;base64,${wavB64}`;
      }
      const safeMime = mime.split(";")[0].trim() || "audio/wav";
      return `data:${safeMime};base64,${inline.data}`;
    } catch (err) {
      console.warn(`Gemini TTS (${model}) exception:`, err);
    }
  }

  return null;
}
