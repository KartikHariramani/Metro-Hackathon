-- UdyogMitra (उद्योगमित्र) — 008_referral_earn.sql
-- Refer & Earn funded strictly out of completed transactions (no cash signup bounties).

DO $$ BEGIN
  CREATE TYPE referral_status AS ENUM ('pending', 'completed', 'paid');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE credit_type AS ENUM ('emergency_restart_credit', 'priority_credit', 'commission_credit');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE commission_status AS ENUM ('earned', 'paid');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3.27 referrals — who referred which factory/dealer
CREATE TABLE IF NOT EXISTS referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_code TEXT NOT NULL UNIQUE,
  referrer_user_id UUID NOT NULL REFERENCES profiles(id),
  referrer_org_id UUID REFERENCES organisations(id),
  referred_org_id UUID REFERENCES organisations(id),
  referred_user_id UUID REFERENCES profiles(id),
  status referral_status NOT NULL DEFAULT 'pending',
  credit_earned NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (credit_earned >= 0),
  credit_paid NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (credit_paid >= 0),
  first_paid_order_id UUID REFERENCES orders(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals (referrer_user_id, status);
CREATE INDEX IF NOT EXISTS idx_referrals_referred ON referrals (referred_org_id);

-- 3.28 priority_credits — zero-cash credits (free express deliveries / top-priority SOS)
CREATE TABLE IF NOT EXISTS priority_credits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  credit_type credit_type NOT NULL,
  balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
  total_earned INTEGER NOT NULL DEFAULT 0,
  total_used INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, credit_type)
);

-- 3.29 commissions — dealer/factory commission split from successful orders
CREATE TABLE IF NOT EXISTS commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  referrer_user_id UUID NOT NULL REFERENCES profiles(id),
  commission_amount NUMERIC(12,2) NOT NULL CHECK (commission_amount >= 0),
  commission_basis TEXT NOT NULL CHECK (commission_basis IN ('emergency_fee', 'dealer_commission')),
  status commission_status NOT NULL DEFAULT 'earned',
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_commissions_referrer ON commissions (referrer_user_id, status);
