"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { VoiceParseResult } from "@/lib/types/database";
import { getLocalTodayISO } from "@/lib/utils/formatCurrency";

export type FinancialTable =
  | "cash_receipts"
  | "loans"
  | "trips"
  | "daily_logs"
  | "supplier_ledger"
  | "handovers";

export interface SavedVoiceRecord {
  table: FinancialTable;
  recordId: string;
  voiceLogId: string;
}

export async function saveConfirmedVoiceEntry(
  supabase: SupabaseClient,
  userId: string,
  result: VoiceParseResult,
  selectedPersonId?: string | null,
  selectedPersonName?: string | null
): Promise<SavedVoiceRecord> {
  const today = getLocalTodayISO();
  const d = result.data ?? {};

  // 1. Create voice_logs record marked confirmed = true
  const { data: voiceLog, error: voiceErr } = await supabase
    .from("voice_logs")
    .insert({
      user_id: userId,
      raw_transcript: result.raw_transcript || "",
      confirmation_speech: result.confirmation_speech,
      parsed_json: result as unknown as Record<string, unknown>,
      confirmed: true,
    })
    .select("id")
    .single();

  if (voiceErr || !voiceLog) {
    throw voiceErr ?? new Error("تعذر حفظ سجل الصوت");
  }

  const voiceLogId = voiceLog.id as string;

  // 2. Insert into the target financial table
  let table: FinancialTable;
  let payload: Record<string, unknown>;

  switch (result.intent) {
    case "cash_receipt": {
      table = "cash_receipts";
      payload = {
        user_id: userId,
        type: d.type === "cash_received" ? "cash_received" : "custody",
        source_name: (d.source_name as string) || selectedPersonName || null,
        amount: Number(d.amount ?? 0),
        expected_date: (d.expected_date as string) || null,
        received_date: (d.received_date as string) || today,
        manual_off_schedule: Boolean(d.manual_off_schedule),
        notes: (d.notes as string) || null,
        voice_log_id: voiceLogId,
      };
      break;
    }

    case "loan": {
      table = "loans";
      payload = {
        user_id: userId,
        contact_id: selectedPersonId ?? null,
        direction: d.direction === "taken" ? "taken" : "given",
        amount: Number(d.amount ?? 0),
        paid_amount: 0,
        loan_date: (d.loan_date as string) || today,
        status: "open",
        notes:
          (d.notes as string) ||
          (!selectedPersonId && d.person_name ? String(d.person_name) : null),
        voice_log_id: voiceLogId,
      };
      break;
    }

    case "trip": {
      table = "trips";
      payload = {
        user_id: userId,
        trip_type: String(d.trip_type || "نقلة"),
        driver_id: selectedPersonId ?? null,
        trip_date: (d.trip_date as string) || today,
        cash_amount: Number(d.cash_amount ?? d.amount ?? 0),
        total_amount:
          d.total_amount !== null && d.total_amount !== undefined
            ? Number(d.total_amount)
            : null,
        notes: (d.notes as string) || null,
        voice_log_id: voiceLogId,
      };
      break;
    }

    case "daily_log": {
      table = "daily_logs";
      payload = {
        user_id: userId,
        direction: d.direction === "in" ? "in" : "out",
        title: String(d.title || "يومية"),
        contact_id: selectedPersonId ?? null,
        amount: Number(d.amount ?? 0),
        log_date: (d.log_date as string) || today,
        notes: (d.notes as string) || null,
        voice_log_id: voiceLogId,
      };
      break;
    }

    case "supplier_ledger": {
      table = "supplier_ledger";
      let supplierId = selectedPersonId ?? null;
      // Ensure supplier exists if spoken name wasn't matched yet
      if (!supplierId) {
        const supName = String(d.supplier_name || selectedPersonName || "مورد").trim();
        const { data: createdSup, error: supErr } = await supabase
          .from("suppliers")
          .insert({ user_id: userId, name: supName })
          .select("id")
          .single();
        if (supErr || !createdSup) {
          throw supErr ?? new Error("تعذر إضافة المورد");
        }
        supplierId = createdSup.id as string;
      }

      payload = {
        user_id: userId,
        supplier_id: supplierId,
        direction: d.direction === "receivable" ? "receivable" : "payable",
        amount: Number(d.amount ?? 0),
        tx_date: (d.tx_date as string) || today,
        is_settled: false,
        notes: (d.notes as string) || null,
        voice_log_id: voiceLogId,
      };
      break;
    }

    case "handover": {
      table = "handovers";
      payload = {
        user_id: userId,
        reference_type:
          (d.reference_type as string) || "general",
        delivered_by: (d.delivered_by as string) || null,
        received_by: (d.received_by as string) || selectedPersonName || null,
        description: String(d.description || "تسليم"),
        amount:
          d.amount !== null && d.amount !== undefined ? Number(d.amount) : null,
        status: "pending",
        voice_log_id: voiceLogId,
      };
      break;
    }

    default:
      throw new Error("لا يمكن حفظ عملية غير مفهومة");
  }

  const { data: inserted, error: insertErr } = await supabase
    .from(table)
    .insert(payload)
    .select("id")
    .single();

  if (insertErr || !inserted) {
    throw insertErr ?? new Error("تعذر حفظ العملية");
  }

  return {
    table,
    recordId: inserted.id as string,
    voiceLogId,
  };
}

export async function undoSavedVoiceEntry(
  supabase: SupabaseClient,
  saved: SavedVoiceRecord
) {
  await Promise.all([
    supabase
      .from(saved.table)
      .update({ is_deleted: true })
      .eq("id", saved.recordId),
    supabase
      .from("voice_logs")
      .update({ confirmed: false })
      .eq("id", saved.voiceLogId),
  ]);
}
