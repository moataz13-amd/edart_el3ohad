import type {
  NumeralSystem,
  SupplierBalanceView,
  SupplierLedgerEntry,
  DashboardSummaryView,
} from "@/lib/types/database";
import { formatCurrency, getLocalTodayISO } from "@/lib/utils/formatCurrency";

export async function shareTextReport(title: string, text: string): Promise<"shared" | "whatsapp"> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text });
      return "shared";
    } catch {
      // User cancelled or share failed — fall through to WhatsApp link
    }
  }
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  if (typeof window !== "undefined") {
    window.open(url, "_blank", "noopener,noreferrer");
  }
  return "whatsapp";
}

export function buildSupplierStatementText(
  supplier: SupplierBalanceView,
  entries: SupplierLedgerEntry[],
  numeralSystem: NumeralSystem = "western"
): string {
  const today = getLocalTodayISO();
  const net = Number(supplier.unsettled_net_balance);
  const netLabel =
    net > 0
      ? `لينا عنده ${formatCurrency(net, numeralSystem, true)}`
      : net < 0
        ? `علينا ليه ${formatCurrency(Math.abs(net), numeralSystem, true)}`
        : "الحساب متصفر";

  const lines: string[] = [
    `كشف حساب مورد: ${supplier.name}`,
    `التاريخ: ${today}`,
    `-----------------------`,
    `إجمالي لينا (غير مسوى): ${formatCurrency(supplier.total_receivable, numeralSystem, true)}`,
    `إجمالي علينا (غير مسوى): ${formatCurrency(supplier.total_payable, numeralSystem, true)}`,
    `الصافي: ${netLabel}`,
  ];

  const recent = entries.filter((e) => !e.is_deleted).slice(0, 10);
  if (recent.length > 0) {
    lines.push(`-----------------------`, `آخر الحركات:`);
    for (const e of recent) {
      const dir = e.direction === "receivable" ? "لينا" : "علينا";
      const status = e.is_settled ? " (مسدد)" : "";
      lines.push(
        `• ${e.tx_date} | ${dir} ${formatCurrency(e.amount, numeralSystem, true)}${status}${e.notes ? ` — ${e.notes}` : ""}`
      );
    }
  }

  return lines.join("\n");
}

export function buildDailySummaryText(
  summary: DashboardSummaryView,
  numeralSystem: NumeralSystem = "western"
): string {
  const today = getLocalTodayISO();
  return [
    `ملخص اليوم (${today})`,
    `-----------------------`,
    `العهد الواصلة: ${formatCurrency(summary.today_custodies_total, numeralSystem, true)}`,
    `المقبوضات: ${formatCurrency(summary.today_cash_received_total, numeralSystem, true)}`,
    `فلوس في غير معادها: ${summary.off_schedule_count} حركة (${formatCurrency(summary.off_schedule_total, numeralSystem, true)})`,
    `نقدي النقلات اليوم: ${formatCurrency(summary.today_trips_cash_total, numeralSystem, true)}`,
    `صافي اليومية: ${formatCurrency(summary.today_daily_net, numeralSystem, true)}`,
    `سلفات مفتوحة (${summary.open_loans_count}): متبقي ${formatCurrency(summary.open_loans_remaining_total, numeralSystem, true)}`,
    `الموردين — لينا: ${formatCurrency(summary.suppliers_total_receivable, numeralSystem, true)} | علينا: ${formatCurrency(summary.suppliers_total_payable, numeralSystem, true)}`,
  ].join("\n");
}
