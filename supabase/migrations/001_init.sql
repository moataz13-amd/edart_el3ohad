-- =============================================================================
-- إدارة العهد والعمليات — Minimalist Zero-Literacy Voice-First Operations App
-- Complete Initial Migration (001_init.sql)
-- =============================================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. app_settings (per-user numeral system & salted SHA-256 admin PIN hash)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_settings (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  numeral_system TEXT NOT NULL DEFAULT 'western' CHECK (numeral_system IN ('western', 'eastern')),
  admin_pin_hash TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. contacts (drivers, workers, other people with optional profile photos)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'other' CHECK (role IN ('driver', 'worker', 'other')),
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contacts_user_id ON public.contacts(user_id);

-- -----------------------------------------------------------------------------
-- 3. suppliers (with optional profile photo)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_suppliers_user_id ON public.suppliers(user_id);

-- -----------------------------------------------------------------------------
-- 4. voice_logs (created before financial tables that reference it)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.voice_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  raw_transcript TEXT NOT NULL DEFAULT '',
  confirmation_speech TEXT,
  parsed_json JSONB,
  confirmed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_voice_logs_user_created ON public.voice_logs(user_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 5. cash_receipts (custodies & cash received + automatic off-schedule flag)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cash_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('custody', 'cash_received')),
  source_name TEXT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  expected_date DATE,
  received_date DATE NOT NULL DEFAULT CURRENT_DATE,
  manual_off_schedule BOOLEAN NOT NULL DEFAULT false,
  is_off_schedule BOOLEAN GENERATED ALWAYS AS (
    manual_off_schedule OR (expected_date IS NOT NULL AND received_date <> expected_date)
  ) STORED,
  notes TEXT,
  voice_log_id UUID REFERENCES public.voice_logs(id) ON DELETE SET NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cash_receipts_user_date ON public.cash_receipts(user_id, received_date DESC) WHERE is_deleted = false;

-- -----------------------------------------------------------------------------
-- 6. loans (advances/loans given or taken)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
  direction TEXT NOT NULL CHECK (direction IN ('given', 'taken')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  loan_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'partial', 'closed')),
  notes TEXT,
  voice_log_id UUID REFERENCES public.voice_logs(id) ON DELETE SET NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loans_user_date ON public.loans(user_id, loan_date DESC) WHERE is_deleted = false;

-- -----------------------------------------------------------------------------
-- 7. trips (hauls/trips with type, driver, date, cash_amount, optional total)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  trip_type TEXT NOT NULL,
  driver_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
  trip_date DATE NOT NULL DEFAULT CURRENT_DATE,
  cash_amount NUMERIC(12, 2) NOT NULL CHECK (cash_amount >= 0),
  total_amount NUMERIC(12, 2) CHECK (total_amount IS NULL OR total_amount >= 0),
  notes TEXT,
  voice_log_id UUID REFERENCES public.voice_logs(id) ON DELETE SET NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trips_user_date ON public.trips(user_id, trip_date DESC) WHERE is_deleted = false;

-- -----------------------------------------------------------------------------
-- 8. daily_logs (daily wages/expenses/income)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.daily_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
  title TEXT NOT NULL,
  contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  log_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  voice_log_id UUID REFERENCES public.voice_logs(id) ON DELETE SET NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_daily_logs_user_date ON public.daily_logs(user_id, log_date DESC) WHERE is_deleted = false;

-- -----------------------------------------------------------------------------
-- 9. supplier_ledger (payable = عليه للمورد, receivable = ليه عند المورد)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.supplier_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('payable', 'receivable')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  tx_date DATE NOT NULL DEFAULT CURRENT_DATE,
  is_settled BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  voice_log_id UUID REFERENCES public.voice_logs(id) ON DELETE SET NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_supplier_ledger_user_date ON public.supplier_ledger(user_id, tx_date DESC) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_supplier_ledger_supplier ON public.supplier_ledger(supplier_id) WHERE is_deleted = false;

-- -----------------------------------------------------------------------------
-- 10. handovers (flexible delivery/handover log with optional receipt photo)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.handovers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  reference_type TEXT NOT NULL DEFAULT 'general' CHECK (reference_type IN ('custody', 'trip', 'supplier', 'customer', 'general')),
  reference_id UUID,
  delivered_by TEXT,
  received_by TEXT,
  description TEXT NOT NULL,
  amount NUMERIC(12, 2) CHECK (amount IS NULL OR amount >= 0),
  handover_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  receipt_image_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed')),
  voice_log_id UUID REFERENCES public.voice_logs(id) ON DELETE SET NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_handovers_user_date ON public.handovers(user_id, handover_date DESC) WHERE is_deleted = false;

-- =============================================================================
-- Row Level Security (RLS) — auth.uid() = user_id
-- =============================================================================

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.handovers ENABLE ROW LEVEL SECURITY;

-- app_settings policies
CREATE POLICY "app_settings_owner_all" ON public.app_settings
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- contacts policies
CREATE POLICY "contacts_owner_all" ON public.contacts
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- suppliers policies
CREATE POLICY "suppliers_owner_all" ON public.suppliers
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- voice_logs policies
CREATE POLICY "voice_logs_owner_all" ON public.voice_logs
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- cash_receipts policies
CREATE POLICY "cash_receipts_owner_all" ON public.cash_receipts
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- loans policies
CREATE POLICY "loans_owner_all" ON public.loans
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- trips policies
CREATE POLICY "trips_owner_all" ON public.trips
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- daily_logs policies
CREATE POLICY "daily_logs_owner_all" ON public.daily_logs
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- supplier_ledger policies
CREATE POLICY "supplier_ledger_owner_all" ON public.supplier_ledger
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- handovers policies
CREATE POLICY "handovers_owner_all" ON public.handovers
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- =============================================================================
-- SQL Views (WITH (security_invoker = true) so RLS applies cleanly)
-- =============================================================================

-- Per-supplier balance view
CREATE OR REPLACE VIEW public.v_supplier_balances
WITH (security_invoker = true) AS
SELECT
  s.id AS supplier_id,
  s.user_id,
  s.name,
  s.phone,
  s.avatar_url,
  s.notes,
  COALESCE(SUM(CASE WHEN l.direction = 'payable' AND l.is_deleted = false THEN l.amount ELSE 0 END), 0)::NUMERIC(12, 2) AS total_payable,
  COALESCE(SUM(CASE WHEN l.direction = 'receivable' AND l.is_deleted = false THEN l.amount ELSE 0 END), 0)::NUMERIC(12, 2) AS total_receivable,
  COALESCE(
    SUM(CASE WHEN l.direction = 'receivable' AND l.is_deleted = false THEN l.amount
             WHEN l.direction = 'payable' AND l.is_deleted = false THEN -l.amount
             ELSE 0 END),
    0
  )::NUMERIC(12, 2) AS net_balance,
  COALESCE(
    SUM(CASE WHEN l.direction = 'receivable' AND l.is_deleted = false AND l.is_settled = false THEN l.amount
             WHEN l.direction = 'payable' AND l.is_deleted = false AND l.is_settled = false THEN -l.amount
             ELSE 0 END),
    0
  )::NUMERIC(12, 2) AS unsettled_net_balance
FROM public.suppliers s
LEFT JOIN public.supplier_ledger l ON l.supplier_id = s.id
GROUP BY s.id, s.user_id, s.name, s.phone, s.avatar_url, s.notes;

-- Loan balances joined with contact info
CREATE OR REPLACE VIEW public.v_loan_balances
WITH (security_invoker = true) AS
SELECT
  l.id,
  l.user_id,
  l.contact_id,
  c.full_name AS contact_name,
  c.phone AS contact_phone,
  c.avatar_url AS contact_avatar_url,
  l.direction,
  l.amount,
  l.paid_amount,
  (l.amount - l.paid_amount)::NUMERIC(12, 2) AS remaining_amount,
  l.loan_date,
  l.status,
  l.notes,
  l.voice_log_id,
  l.is_deleted,
  l.created_at
FROM public.loans l
LEFT JOIN public.contacts c ON c.id = l.contact_id;

-- Daily summary grouped by log_date
CREATE OR REPLACE VIEW public.v_daily_summary
WITH (security_invoker = true) AS
SELECT
  user_id,
  log_date,
  COALESCE(SUM(CASE WHEN direction = 'in' THEN amount ELSE 0 END), 0)::NUMERIC(12, 2) AS total_in,
  COALESCE(SUM(CASE WHEN direction = 'out' THEN amount ELSE 0 END), 0)::NUMERIC(12, 2) AS total_out,
  COALESCE(SUM(CASE WHEN direction = 'in' THEN amount ELSE -amount END), 0)::NUMERIC(12, 2) AS net_daily
FROM public.daily_logs
WHERE is_deleted = false
GROUP BY user_id, log_date;

-- Dashboard summary (today's KPIs + open loans + aggregate suppliers)
CREATE OR REPLACE VIEW public.v_dashboard_summary
WITH (security_invoker = true) AS
SELECT
  u.id AS user_id,
  COALESCE((
    SELECT SUM(amount) FROM public.cash_receipts
    WHERE user_id = u.id AND is_deleted = false AND type = 'custody' AND received_date = CURRENT_DATE
  ), 0)::NUMERIC(12, 2) AS today_custodies_total,
  COALESCE((
    SELECT SUM(amount) FROM public.cash_receipts
    WHERE user_id = u.id AND is_deleted = false AND type = 'cash_received' AND received_date = CURRENT_DATE
  ), 0)::NUMERIC(12, 2) AS today_cash_received_total,
  COALESCE((
    SELECT COUNT(*) FROM public.cash_receipts
    WHERE user_id = u.id AND is_deleted = false AND is_off_schedule = true
  ), 0)::INTEGER AS off_schedule_count,
  COALESCE((
    SELECT SUM(amount) FROM public.cash_receipts
    WHERE user_id = u.id AND is_deleted = false AND is_off_schedule = true
  ), 0)::NUMERIC(12, 2) AS off_schedule_total,
  COALESCE((
    SELECT SUM(cash_amount) FROM public.trips
    WHERE user_id = u.id AND is_deleted = false AND trip_date = CURRENT_DATE
  ), 0)::NUMERIC(12, 2) AS today_trips_cash_total,
  COALESCE((
    SELECT COUNT(*) FROM public.loans
    WHERE user_id = u.id AND is_deleted = false AND status IN ('open', 'partial')
  ), 0)::INTEGER AS open_loans_count,
  COALESCE((
    SELECT SUM(amount - paid_amount) FROM public.loans
    WHERE user_id = u.id AND is_deleted = false AND status IN ('open', 'partial')
  ), 0)::NUMERIC(12, 2) AS open_loans_remaining_total,
  COALESCE((
    SELECT SUM(amount) FROM public.supplier_ledger
    WHERE user_id = u.id AND is_deleted = false AND direction = 'payable' AND is_settled = false
  ), 0)::NUMERIC(12, 2) AS suppliers_total_payable,
  COALESCE((
    SELECT SUM(amount) FROM public.supplier_ledger
    WHERE user_id = u.id AND is_deleted = false AND direction = 'receivable' AND is_settled = false
  ), 0)::NUMERIC(12, 2) AS suppliers_total_receivable,
  COALESCE((
    SELECT SUM(CASE WHEN direction = 'in' THEN amount ELSE -amount END) FROM public.daily_logs
    WHERE user_id = u.id AND is_deleted = false AND log_date = CURRENT_DATE
  ), 0)::NUMERIC(12, 2) AS today_daily_net
FROM auth.users u
WHERE u.id = auth.uid();

-- =============================================================================
-- Private Supabase Storage Buckets (receipts & avatars)
-- Path convention: {auth.uid()}/{filename}
-- =============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('receipts', 'receipts', false),
  ('avatars', 'avatars', false)
ON CONFLICT (id) DO NOTHING;

-- receipts bucket policies
CREATE POLICY "receipts_owner_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'receipts' AND name LIKE (auth.uid()::text || '/%'));

CREATE POLICY "receipts_owner_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'receipts' AND name LIKE (auth.uid()::text || '/%'));

CREATE POLICY "receipts_owner_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'receipts' AND name LIKE (auth.uid()::text || '/%'))
  WITH CHECK (bucket_id = 'receipts' AND name LIKE (auth.uid()::text || '/%'));

CREATE POLICY "receipts_owner_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'receipts' AND name LIKE (auth.uid()::text || '/%'));

-- avatars bucket policies
CREATE POLICY "avatars_owner_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND name LIKE (auth.uid()::text || '/%'));

CREATE POLICY "avatars_owner_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND name LIKE (auth.uid()::text || '/%'));

CREATE POLICY "avatars_owner_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND name LIKE (auth.uid()::text || '/%'))
  WITH CHECK (bucket_id = 'avatars' AND name LIKE (auth.uid()::text || '/%'));

CREATE POLICY "avatars_owner_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND name LIKE (auth.uid()::text || '/%'));
