-- UdyogMitra (उद्योगमित्र) — 006_borrow_loans.sql
-- "Borrow & Replace in 48 Hours" mode: lend backup spare part with digital IOU + refundable UPI hold.

DO $$ BEGIN
  CREATE TYPE borrow_status AS ENUM ('requested', 'approved', 'active', 'returned', 'overdue', 'cancelled', 'disputed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE upi_hold_status AS ENUM ('held', 'released', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3.22 borrow_loans — digital IOU for lending a spare part between neighbouring factories
CREATE TABLE IF NOT EXISTS borrow_loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_number TEXT NOT NULL UNIQUE,
  borrower_org_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  lender_org_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  part_title TEXT NOT NULL CHECK (char_length(part_title) BETWEEN 3 AND 180),
  part_number TEXT,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  upi_hold_amount NUMERIC(12,2) NOT NULL CHECK (upi_hold_amount >= 0),
  upi_hold_id TEXT,
  upi_hold_status upi_hold_status NOT NULL DEFAULT 'held',
  due_at TIMESTAMPTZ NOT NULL, -- borrower requested + 48 hours
  replaced_at TIMESTAMPTZ,
  status borrow_status NOT NULL DEFAULT 'requested',
  borrower_note TEXT NOT NULL DEFAULT '',
  lender_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_borrow_loans_borrower ON borrow_loans (borrower_org_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_borrow_loans_lender ON borrow_loans (lender_org_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_borrow_loans_due ON borrow_loans (status, due_at) WHERE status IN ('active','overdue');

-- 3.23 upi_holds — refundable UPI authorization held until replacement part returned
CREATE TABLE IF NOT EXISTS upi_holds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  borrow_loan_id UUID NOT NULL REFERENCES borrow_loans(id) ON DELETE CASCADE,
  upi_reference TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  status upi_hold_status NOT NULL DEFAULT 'held',
  held_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  released_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_upi_holds_loan ON upi_holds (borrow_loan_id);
