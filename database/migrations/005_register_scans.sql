-- UdyogMitra (उद्योगमित्र) — 005_register_scans.sql
-- Register-Photo AI Scan: photograph handwritten stock register / ugly Excel,
-- AI parses approximate matches so imperfect data still becomes searchable stock.

DO $$ BEGIN
  CREATE TYPE register_scan_status AS ENUM ('uploaded', 'parsing', 'parsed', 'reviewed', 'published', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3.20 register_scans — uploaded register photos / excel sheets awaiting AI parse
CREATE TABLE IF NOT EXISTS register_scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_number TEXT NOT NULL UNIQUE,
  supplier_org_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES profiles(id),
  file_url TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('image', 'excel')),
  ocr_raw_text TEXT,
  status register_scan_status NOT NULL DEFAULT 'uploaded',
  parsed_items_count INTEGER NOT NULL DEFAULT 0,
  published_items_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_register_scans_supplier ON register_scans (supplier_org_id, status, created_at DESC);

-- 3.21 parsed_register_items — AI-extracted approximate stock lines awaiting supplier confirmation
CREATE TABLE IF NOT EXISTS parsed_register_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  register_scan_id UUID NOT NULL REFERENCES register_scans(id) ON DELETE CASCADE,
  part_title TEXT NOT NULL CHECK (char_length(part_title) BETWEEN 3 AND 180),
  part_number TEXT,
  brand TEXT,
  category part_category NOT NULL DEFAULT 'other',
  suggested_quantity INTEGER NOT NULL DEFAULT 1 CHECK (suggested_quantity >= 1),
  suggested_unit_price NUMERIC(12,2),
  confidence_score NUMERIC(3,2) NOT NULL DEFAULT 0 CHECK (confidence_score BETWEEN 0 AND 1),
  ai_notes TEXT NOT NULL DEFAULT '',
  is_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  listing_id UUID REFERENCES supplier_listings(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parsed_items_scan ON parsed_register_items (register_scan_id, is_confirmed);
