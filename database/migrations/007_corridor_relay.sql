-- UdyogMitra — 007_corridor_relay.sql
-- Tier 1 (factory-to-factory bike, <5km MIDC) & Tier 2 (Corridor Relay Express via commuter buses).

DO $$ BEGIN
  CREATE TYPE delivery_tier AS ENUM ('tier1_midc', 'tier2_corridor');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE courier_status AS ENUM ('registered', 'verified', 'active', 'suspended', 'offline');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE relay_leg_status AS ENUM ('at_hub', 'in_transit_bus', 'at_drop_hub', 'last_mile', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3.24 delivery_tier extension on deliveries (separate ALTER TABLE per column)
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS delivery_tier delivery_tier;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS tier1_runner_type TEXT CHECK (tier1_runner_type IN ('security_peon', 'midc_runner', 'own_bike'));
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS tier1_runner_name TEXT;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS hub_pickup TEXT CHECK (hub_pickup IN ('chhatrapati_square'));
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS hub_dropoff TEXT CHECK (hub_dropoff IN ('butibori_stop'));
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS commuter_courier_id UUID;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS corridor_route TEXT DEFAULT 'Chhatrapati Square → Butibori/MIHAN';
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS handling_fee_paise INTEGER DEFAULT 0;

-- 3.25 commuter_couriers — verified daily commuters riding Chhatrapati → Butibori buses
CREATE TABLE IF NOT EXISTS commuter_couriers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  bus_route TEXT NOT NULL DEFAULT 'Chhatrapati Square → Butibori/MIHAN',
  usual_boarding_stop TEXT NOT NULL,
  usual_alighting_stop TEXT NOT NULL,
  id_proof_url TEXT,
  verification_status courier_status NOT NULL DEFAULT 'registered',
  trips_completed INTEGER NOT NULL DEFAULT 0,
  earnings_paise INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.26 relay_legs — track each leg of corridor relay
CREATE TABLE IF NOT EXISTS relay_legs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id UUID NOT NULL REFERENCES deliveries(id) ON DELETE CASCADE,
  leg_number INTEGER NOT NULL DEFAULT 1 CHECK (leg_number >= 1),
  leg_type TEXT NOT NULL CHECK (leg_type IN ('hub_drop', 'bus_carry', 'last_mile_dash', 'factory_to_factory_bike')),
  from_location TEXT NOT NULL,
  to_location TEXT NOT NULL,
  handled_by UUID REFERENCES commuter_couriers(id),
  otp TEXT NOT NULL,
  otp_verified_at TIMESTAMPTZ,
  photo_proof_url TEXT,
  status relay_leg_status NOT NULL DEFAULT 'at_hub',
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_relay_legs_delivery ON relay_legs (delivery_id, leg_number);