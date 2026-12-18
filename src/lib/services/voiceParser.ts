"use client";

import type {
  Contact,
  Supplier,
  VoiceParseResult,
} from "@/lib/types/database";
import { getLocalTodayISO } from "@/lib/utils/formatCurrency";

export interface ParseVoiceParams {
  audioBlob: Blob;
  mimeType: string;
  accessToken: string;
  contacts: Pick<Contact, "id" | "full_name" | "role">[];
  suppliers: Pick<Supplier, "id" | "name">[];
  pendingDraft?: Record<string, unknown> | null;
}

export async function parseVoiceAudio({
  audioBlob,
  mimeType,
  accessToken,
  contacts,
  suppliers,
  pendingDraft,
}: ParseVoiceParams): Promise<VoiceParseResult> {
  const formData = new FormData();
  const ext = mimeType.includes("wav")
    ? "wav"
    : mimeType.includes("mp4")
      ? "m4a"
      : mimeType.includes("ogg")
        ? "ogg"
        : "webm";

  formData.append("audio", audioBlob, `voice.${ext}`);
  formData.append("mimeType", mimeType);
  formData.append("currentDate", getLocalTodayISO());
  formData.append("contacts", JSON.stringify(contacts));
  formData.append("suppliers", JSON.stringify(suppliers));
  if (pendingDraft) {
    formData.append("pendingDraft", JSON.stringify(pendingDraft));
  }

  const res = await fetch("/api/parse-voice", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: formData,
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    const msg =
      (errBody as { error?: string } | null)?.error ??
      "حصلت مشكلة في فهم الصوت، جرب تاني";
    throw new Error(msg);
  }

  return (await res.json()) as VoiceParseResult;
}
