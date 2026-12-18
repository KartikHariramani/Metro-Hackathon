-- UdyogMitra (उद्योगमित्र) — 004_driver_locations.sql
-- Live delivery tracking: driver broadcasts GPS pings, order parties follow progress.

DO $$ BEGIN
  CREATE TYPE location_source AS ENUM ('gps', 'manual');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3.18 driver_locations — latest GPS ping per driver (kept small: one row per driver)
CREATE TABLE IF NOT EXISTS driver_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  order_id UUID REFERENCES deliveries(id) ON DELETE SET NULL,
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  source location_source NOT NULL DEFAULT 'gps',
  accuracy_m INTEGER,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_driver_locations_driver ON driver_locations (driver_id);
CREATE INDEX IF NOT EXISTS idx_driver_locations_order ON driver_locations (order_id) WHERE order_id IS NOT NULL;

-- 3.19 delivery_location_pings — history of location pings for ETA replay / audit
CREATE TABLE IF NOT EXISTS delivery_location_pings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id UUID NOT NULL REFERENCES deliveries(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_delivery_location_pings_delivery ON delivery_location_pings (delivery_id, recorded_at DESC);
