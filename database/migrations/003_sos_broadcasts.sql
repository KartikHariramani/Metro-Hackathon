-- UdyogMitra (उद्योगमित्र) — 003_sos_broadcasts.sql
-- Demand-First "SOS Broadcast" tables for zero-tech spare-part discovery.

DO $$ BEGIN
  CREATE TYPE sos_status AS ENUM ('open', 'responded', 'fulfilled', 'cancelled', 'expired');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE sos_response_type AS ENUM ('yes_have_it', 'no_dont_have_it');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE notification_channel AS ENUM ('whatsapp', 'sms');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE notification_status AS ENUM ('queued', 'sent', 'failed', 'delivered', 'read');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3.15 sos_broadcasts — panicked factory hits "Line Stopped — Find Part"
CREATE TABLE IF NOT EXISTS sos_broadcasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sos_number TEXT NOT NULL UNIQUE,
  factory_org_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES profiles(id),
  part_title TEXT NOT NULL CHECK (char_length(part_title) BETWEEN 3 AND 180),
  part_number TEXT,
  brand_preference TEXT,
  category part_category NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  urgency urgency_level NOT NULL DEFAULT 'production_stopping',
  estimated_downtime_cost_per_hour NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (estimated_downtime_cost_per_hour >= 0),
  ai_extracted_specs JSONB NOT NULL DEFAULT '{}'::jsonb,
  ocr_extracted_text TEXT,
  images TEXT[] NOT NULL DEFAULT '{}',
  voice_note_url TEXT,
  delivery_lat DOUBLE PRECISION NOT NULL,
  delivery_lng DOUBLE PRECISION NOT NULL,
  search_radius_km INTEGER NOT NULL DEFAULT 10 CHECK (search_radius_km BETWEEN 1 AND 50),
  status sos_status NOT NULL DEFAULT 'open',
  responded_count INTEGER NOT NULL DEFAULT 0,
  fulfilled_by_org_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sos_broadcasts_factory ON sos_broadcasts (factory_org_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sos_broadcasts_open ON sos_broadcasts (status, urgency, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sos_broadcasts_location ON sos_broadcasts USING GIST (ST_SetSRID(ST_MakePoint(delivery_lng, delivery_lat), 4326));

-- 3.16 sos_responses — "Haan, Hai" / "Nahi, Nahi" reply from neighbouring factory/dealer/repair shop
CREATE TABLE IF NOT EXISTS sos_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sos_broadcast_id UUID NOT NULL REFERENCES sos_broadcasts(id) ON DELETE CASCADE,
  responding_org_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  responding_user_id UUID NOT NULL REFERENCES profiles(id),
  response_type sos_response_type NOT NULL,
  estimated_price NUMERIC(12,2),
  available_quantity INTEGER,
  can_lend_borrow BOOLEAN NOT NULL DEFAULT FALSE,
  message TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (sos_broadcast_id, responding_org_id)
);

CREATE INDEX IF NOT EXISTS idx_sos_responses_broadcast ON sos_responses (sos_broadcast_id, response_type);

-- 3.17 sos_notification_log — WhatsApp/SMS blast log to nearby factories, dealers, repair shops
CREATE TABLE IF NOT EXISTS sos_notification_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sos_broadcast_id UUID NOT NULL REFERENCES sos_broadcasts(id) ON DELETE CASCADE,
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('factory', 'dealer', 'repair_shop')),
  recipient_phone TEXT NOT NULL,
  channel notification_channel NOT NULL,
  status notification_status NOT NULL DEFAULT 'queued',
  provider_message_id TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sos_notification_log_broadcast ON sos_notification_log (sos_broadcast_id, status);
