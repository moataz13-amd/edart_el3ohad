export type NumeralSystem = "western" | "eastern";
export type ContactRole = "driver" | "worker" | "other";
export type CashReceiptType = "custody" | "cash_received";
export type LoanDirection = "given" | "taken";
export type LoanStatus = "open" | "partial" | "closed";
export type DailyDirection = "in" | "out";
export type SupplierDirection = "payable" | "receivable";
export type HandoverRefType =
  | "custody"
  | "trip"
  | "supplier"
  | "customer"
  | "general";
export type HandoverStatus = "pending" | "confirmed";

export type VoiceIntent =
  | "cash_receipt"
  | "loan"
  | "trip"
  | "daily_log"
  | "supplier_ledger"
  | "handover"
  | "unknown";

export interface AppSettings {
  user_id: string;
  numeral_system: NumeralSystem;
  admin_pin_hash: string | null;
  updated_at: string;
}

export interface Contact {
  id: string;
  user_id: string;
  full_name: string;
  phone: string | null;
  role: ContactRole;
  avatar_url: string | null;
  created_at: string;
}

export interface Supplier {
  id: string;
  user_id: string;
  name: string;
  phone: string | null;
  avatar_url: string | null;
  notes: string | null;
  created_at: string;
}

export interface VoiceLog {
  id: string;
  user_id: string;
  raw_transcript: string;
  confirmation_speech: string | null;
  parsed_json: Record<string, unknown> | null;
  confirmed: boolean;
  created_at: string;
}

export interface CashReceipt {
  id: string;
  user_id: string;
  type: CashReceiptType;
  source_name: string | null;
  amount: number;
  expected_date: string | null;
  received_date: string;
  manual_off_schedule: boolean;
  is_off_schedule: boolean;
  notes: string | null;
  voice_log_id: string | null;
  is_deleted: boolean;
  created_at: string;
}

export interface Loan {
  id: string;
  user_id: string;
  contact_id: string | null;
  direction: LoanDirection;
  amount: number;
  paid_amount: number;
  loan_date: string;
  status: LoanStatus;
  notes: string | null;
  voice_log_id: string | null;
  is_deleted: boolean;
  created_at: string;
}

export interface LoanBalanceView extends Loan {
  contact_name: string | null;
  contact_phone: string | null;
  contact_avatar_url: string | null;
  remaining_amount: number;
}

export interface Trip {
  id: string;
  user_id: string;
  trip_type: string;
  driver_id: string | null;
  trip_date: string;
  cash_amount: number;
  total_amount: number | null;
  notes: string | null;
  voice_log_id: string | null;
  is_deleted: boolean;
  created_at: string;
  driver?: Pick<Contact, "id" | "full_name" | "avatar_url" | "phone"> | null;
}

export interface DailyLog {
  id: string;
  user_id: string;
  direction: DailyDirection;
  title: string;
  contact_id: string | null;
  amount: number;
  log_date: string;
  notes: string | null;
  voice_log_id: string | null;
  is_deleted: boolean;
  created_at: string;
  contact?: Pick<Contact, "id" | "full_name" | "avatar_url" | "phone"> | null;
}

export interface SupplierLedgerEntry {
  id: string;
  user_id: string;
  supplier_id: string;
  direction: SupplierDirection;
  amount: number;
  tx_date: string;
  is_settled: boolean;
  notes: string | null;
  voice_log_id: string | null;
  is_deleted: boolean;
  created_at: string;
  supplier?: Pick<Supplier, "id" | "name" | "avatar_url" | "phone"> | null;
}

export interface SupplierBalanceView {
  supplier_id: string;
  user_id: string;
  name: string;
  phone: string | null;
  avatar_url: string | null;
  notes: string | null;
  total_payable: number;
  total_receivable: number;
  net_balance: number;
  unsettled_net_balance: number;
}

export interface Handover {
  id: string;
  user_id: string;
  reference_type: HandoverRefType;
  reference_id: string | null;
  delivered_by: string | null;
  received_by: string | null;
  description: string;
  amount: number | null;
  handover_date: string;
  receipt_image_url: string | null;
  status: HandoverStatus;
  voice_log_id: string | null;
  is_deleted: boolean;
  created_at: string;
}

export interface DailySummaryView {
  user_id: string;
  log_date: string;
  total_in: number;
  total_out: number;
  net_daily: number;
}

export interface DashboardSummaryView {
  user_id: string;
  today_custodies_total: number;
  today_cash_received_total: number;
  off_schedule_count: number;
  off_schedule_total: number;
  today_trips_cash_total: number;
  open_loans_count: number;
  open_loans_remaining_total: number;
  suppliers_total_payable: number;
  suppliers_total_receivable: number;
  today_daily_net: number;
}

export interface VoiceParseResult {
  intent: VoiceIntent;
  confidence: number;
  raw_transcript: string;
  data: Record<string, unknown>;
  missing_fields: string[];
  confirmation_speech: string;
  follow_up_question_ar: string | null;
  audio_base64: string | null;
}

export interface PersonCandidate {
  id: string;
  name: string;
  avatar_url: string | null;
  kind: "contact" | "supplier";
  score: number;
}
