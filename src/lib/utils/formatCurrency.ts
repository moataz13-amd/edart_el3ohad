import type { NumeralSystem } from "@/lib/types/database";

const EASTERN_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

export function toEasternDigits(value: string): string {
  return value.replace(/\d/g, (d) => EASTERN_DIGITS[Number(d)] ?? d);
}

export function formatNumber(
  value: number | string | null | undefined,
  numeralSystem: NumeralSystem = "western",
  decimals = 0
): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return numeralSystem === "eastern" ? "٠" : "0";

  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);

  return numeralSystem === "eastern" ? toEasternDigits(formatted) : formatted;
}

export function formatCurrency(
  value: number | string | null | undefined,
  numeralSystem: NumeralSystem = "western",
  showUnit = false
): string {
  const num = Number(value ?? 0);
  const hasDecimals = Number.isFinite(num) && Math.abs(num % 1) > 0.001;
  const formatted = formatNumber(num, numeralSystem, hasDecimals ? 2 : 0);
  return showUnit ? `${formatted} ج` : formatted;
}

export function formatShortDate(
  isoDate: string | null | undefined,
  numeralSystem: NumeralSystem = "western"
): string {
  if (!isoDate) return "";
  const datePart = isoDate.slice(0, 10);
  const today = getLocalTodayISO();
  if (datePart === today) return "النهاردة";

  const yDate = new Date();
  yDate.setDate(yDate.getDate() - 1);
  if (datePart === toLocalISODate(yDate)) return "امبارح";

  const [y, m, d] = datePart.split("-");
  if (!y || !m || !d) return datePart;
  const text = `${Number(d)}/${Number(m)}`;
  return numeralSystem === "eastern" ? toEasternDigits(text) : text;
}

export function toLocalISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getLocalTodayISO(): string {
  return toLocalISODate(new Date());
}
