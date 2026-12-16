-- UdyogMitra (उद्योगमित्र) — 001_initial_schema.sql
-- Target: Supabase PostgreSQL 15+ with PostGIS & pgcrypto

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- 1. Enums
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('factory', 'supplier', 'driver', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE verification_status AS ENUM ('unverified', 'pending', 'verified', 'rejected', 'suspended');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE org_type AS ENUM ('factory', 'supplier');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE part_category AS ENUM (
    'bearings', 'belts_chains', 'motors', 'valves', 'sensors',
    'pumps', 'hydraulics', 'pneumatics', 'electrical', 'fasteners', 'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE urgency_level AS ENUM ('normal', 'urgent', 'production_stopping');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE order_status AS ENUM (
    'pending_payment', 'confirmed', 'preparing', 'ready_for_pickup',
    'in_transit', 'delivered', 'completed', 'cancelled', 'disputed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE delivery_status AS ENUM (
    'matching', 'offered', 'assigned', 'en_route_to_pickup',
    'picked_up', 'in_transit', 'delivered', 'cancelled', 'failed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Timestamp trigger helper
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 3. Tables

-- 3.1 organisations
CREATE TABLE IF NOT EXISTS organisations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 150),
  type org_type NOT NULL,
  gst_number TEXT,
  business_reg_number TEXT,
  industry_sector TEXT,
  contact_email TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  address_line1 TEXT NOT NULL,
  address_line2 TEXT DEFAULT '',
  city TEXT NOT NULL,
  industrial_zone TEXT DEFAULT '',
  state TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'IN',
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  location GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography) STORED,
  verification_status verification_status NOT NULL DEFAULT 'pending',
  verification_docs JSONB NOT NULL DEFAULT '[]'::jsonb,
  verified_by UUID,
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  avg_rating NUMERIC(3,2) NOT NULL DEFAULT 5.00,
  review_count INTEGER NOT NULL DEFAULT 0,
  avg_response_minutes INTEGER NOT NULL DEFAULT 0,
  fulfilment_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 100.00,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_organisations_location ON organisations USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_organisations_type_status ON organisations (type, verification_status) WHERE is_deleted = FALSE;

-- 3.2 profiles (linked 1-to-1 with Supabase auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 100),
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  role user_role NOT NULL,
  organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
  org_role TEXT CHECK (org_role IN ('owner', 'manager', 'operator')),
  verification_status verification_status NOT NULL DEFAULT 'pending',
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_org ON profiles (organisation_id, role);

-- 3.3 supplier_listings
CREATE TABLE IF NOT EXISTS supplier_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_org_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES profiles(id),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 180),
  part_number TEXT NOT NULL,
  alternate_part_numbers TEXT[] NOT NULL DEFAULT '{}',
  brand TEXT NOT NULL,
  category part_category NOT NULL,
  condition TEXT NOT NULL DEFAULT 'new' CHECK (condition IN ('new', 'refurbished', 'surplus_oem')),
  description TEXT NOT NULL DEFAULT '',
  specifications JSONB NOT NULL DEFAULT '{}'::jsonb,
  images TEXT[] NOT NULL DEFAULT '{}',
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  stock_quantity INTEGER NOT NULL CHECK (stock_quantity >= 0),
  min_order_quantity INTEGER NOT NULL DEFAULT 1 CHECK (min_order_quantity >= 1),
  package_weight_kg NUMERIC(10,2) NOT NULL CHECK (package_weight_kg > 0),
  package_length_cm NUMERIC(10,2) NOT NULL CHECK (package_length_cm > 0),
  package_width_cm NUMERIC(10,2) NOT NULL CHECK (package_width_cm > 0),
  package_height_cm NUMERIC(10,2) NOT NULL CHECK (package_height_cm > 0),
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  location GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography) STORED,
  last_stock_confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  moderation_status TEXT NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('approved', 'flagged', 'removed')),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listings_location ON supplier_listings USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_listings_org_active ON supplier_listings (supplier_org_id, is_active) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_listings_part_number ON supplier_listings (part_number, category);

-- 3.4 part_requests
CREATE TABLE IF NOT EXISTS part_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number TEXT NOT NULL UNIQUE,
  factory_org_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES profiles(id),
  part_title TEXT NOT NULL,
  part_number TEXT,
  brand_preference TEXT,
  allow_equivalent BOOLEAN NOT NULL DEFAULT TRUE,
  category part_category NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  urgency urgency_level NOT NULL DEFAULT 'normal',
  required_by TIMESTAMPTZ NOT NULL,
  max_budget_per_unit NUMERIC(12,2),
  description TEXT NOT NULL DEFAULT '',
  images TEXT[] NOT NULL DEFAULT '{}',
  ocr_extracted_text TEXT,
  delivery_address JSONB NOT NULL,
  delivery_lat DOUBLE PRECISION NOT NULL,
  delivery_lng DOUBLE PRECISION NOT NULL,
  search_radius_km INTEGER NOT NULL DEFAULT 50 CHECK (search_radius_km BETWEEN 5 AND 250),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'quoted', 'ordered', 'cancelled', 'expired')),
  selected_quotation_id UUID,
  quotation_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_part_requests_factory ON part_requests (factory_org_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_part_requests_open ON part_requests (status, urgency, created_at DESC);

-- 3.5 quotations
CREATE TABLE IF NOT EXISTS quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  part_request_id UUID NOT NULL REFERENCES part_requests(id) ON DELETE CASCADE,
  supplier_org_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  submitted_by UUID NOT NULL REFERENCES profiles(id),
  supplier_listing_id UUID REFERENCES supplier_listings(id) ON DELETE SET NULL,
  offered_part_title TEXT NOT NULL,
  offered_part_number TEXT NOT NULL,
  offered_brand TEXT NOT NULL,
  is_alternative_part BOOLEAN NOT NULL DEFAULT FALSE,
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  quantity_available INTEGER NOT NULL CHECK (quantity_available >= 1),
  estimated_prep_minutes INTEGER NOT NULL DEFAULT 30 CHECK (estimated_prep_minutes >= 5),
  estimated_package_weight_kg NUMERIC(10,2) NOT NULL CHECK (estimated_package_weight_kg > 0),
  estimated_dimensions_cm JSONB NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  valid_until TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'accepted', 'rejected', 'withdrawn', 'expired')),
  response_time_minutes INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (part_request_id, supplier_org_id)
);

-- 3.6 orders
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  idempotency_key TEXT UNIQUE,
  factory_org_id UUID NOT NULL REFERENCES organisations(id),
  supplier_org_id UUID NOT NULL REFERENCES organisations(id),
  part_request_id UUID REFERENCES part_requests(id),
  quotation_id UUID REFERENCES quotations(id),
  supplier_listing_id UUID REFERENCES supplier_listings(id),
  created_by UUID NOT NULL REFERENCES profiles(id),
  item_snapshot JSONB NOT NULL,
  pricing JSONB NOT NULL,
  pickup_address JSONB NOT NULL,
  delivery_address JSONB NOT NULL,
  urgency urgency_level NOT NULL DEFAULT 'normal',
  required_by TIMESTAMPTZ NOT NULL,
  status order_status NOT NULL DEFAULT 'confirmed',
  status_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  reported_downtime_saved_minutes INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_factory ON orders (factory_org_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_supplier ON orders (supplier_org_id, status, created_at DESC);

-- 3.7 drivers
CREATE TABLE IF NOT EXISTS drivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('two_wheeler', 'three_wheeler', 'hatchback', 'pickup_van', 'mini_truck')),
  vehicle_registration_no TEXT NOT NULL UNIQUE,
  license_number TEXT NOT NULL,
  license_expiry DATE NOT NULL,
  max_weight_kg NUMERIC(10,2) NOT NULL CHECK (max_weight_kg > 0),
  max_volume_cm3 NUMERIC(14,2) NOT NULL CHECK (max_volume_cm3 >= 100),
  verification_status verification_status NOT NULL DEFAULT 'pending',
  verification_docs JSONB NOT NULL DEFAULT '[]'::jsonb,
  verified_by UUID REFERENCES profiles(id),
  verified_at TIMESTAMPTZ,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  rating_avg NUMERIC(3,2) NOT NULL DEFAULT 5.00,
  completed_deliveries_count INTEGER NOT NULL DEFAULT 0,
  total_earnings NUMERIC(12,2) NOT NULL DEFAULT 0,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.8 driver_routes
CREATE TABLE IF NOT EXISTS driver_routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  origin_address TEXT NOT NULL,
  origin_lat DOUBLE PRECISION NOT NULL,
  origin_lng DOUBLE PRECISION NOT NULL,
  destination_address TEXT NOT NULL,
  destination_lat DOUBLE PRECISION NOT NULL,
  destination_lng DOUBLE PRECISION NOT NULL,
  route_bbox JSONB NOT NULL,
  departure_time TIMESTAMPTZ NOT NULL,
  estimated_arrival_time TIMESTAMPTZ NOT NULL,
  max_detour_km NUMERIC(6,2) NOT NULL DEFAULT 15 CHECK (max_detour_km BETWEEN 1 AND 50),
  available_weight_kg NUMERIC(10,2) NOT NULL CHECK (available_weight_kg > 0),
  available_volume_cm3 NUMERIC(14,2) NOT NULL CHECK (available_volume_cm3 >= 100),
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'active', 'completed', 'cancelled', 'expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_driver_routes_active ON driver_routes (status, departure_time, available_weight_kg);

-- 3.9 deliveries
CREATE TABLE IF NOT EXISTS deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  pickup_lat DOUBLE PRECISION NOT NULL,
  pickup_lng DOUBLE PRECISION NOT NULL,
  dropoff_lat DOUBLE PRECISION NOT NULL,
  dropoff_lng DOUBLE PRECISION NOT NULL,
  pickup_zone_label TEXT NOT NULL,
  dropoff_zone_label TEXT NOT NULL,
  package_weight_kg NUMERIC(10,2) NOT NULL,
  package_volume_cm3 NUMERIC(14,2) NOT NULL,
  required_by TIMESTAMPTZ NOT NULL,
  status delivery_status NOT NULL DEFAULT 'matching',
  offers JSONB NOT NULL DEFAULT '[]'::jsonb,
  assigned_driver_id UUID REFERENCES drivers(id),
  assigned_route_id UUID REFERENCES driver_routes(id),
  assigned_at TIMESTAMPTZ,
  pickup_otp_hash TEXT,
  delivery_otp_hash TEXT,
  pickup_otp_plain TEXT,
  delivery_otp_plain TEXT,
  picked_up_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  proof_of_delivery_url TEXT,
  driver_payout_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  estimated_detour_km NUMERIC(6,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.10 notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  reference_type TEXT,
  reference_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, is_read, created_at DESC);

-- 3.11 reviews
CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  reviewer_user_id UUID NOT NULL REFERENCES profiles(id),
  target_type TEXT NOT NULL CHECK (target_type IN ('supplier', 'driver')),
  target_id UUID NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, reviewer_user_id, target_type)
);

-- 3.12 disputes
CREATE TABLE IF NOT EXISTS disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_number TEXT NOT NULL UNIQUE,
  order_id UUID NOT NULL REFERENCES orders(id),
  raised_by_user_id UUID NOT NULL REFERENCES profiles(id),
  category TEXT NOT NULL CHECK (category IN ('wrong_part', 'damaged_in_transit', 'delayed_delivery', 'missing_quantity', 'payment_issue', 'other')),
  description TEXT NOT NULL,
  evidence_urls TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'resolved', 'closed')),
  assigned_admin_id UUID REFERENCES profiles(id),
  resolution_notes TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.13 payments
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  payer_org_id UUID NOT NULL REFERENCES organisations(id),
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  payment_method TEXT NOT NULL DEFAULT 'invoice_net30',
  provider_name TEXT,
  provider_order_id TEXT,
  provider_payment_id TEXT,
  status TEXT NOT NULL DEFAULT 'authorized' CHECK (status IN ('pending', 'authorized', 'captured', 'failed', 'refunded')),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.14 audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES profiles(id),
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC);

-- 4. Atomic PostgreSQL RPCs for Stock Reservation & Delivery Assignment
CREATE OR REPLACE FUNCTION atomic_decrement_stock(p_listing_id UUID, p_qty INTEGER)
RETURNS BOOLEAN AS $$
DECLARE
  rows_affected INTEGER;
BEGIN
  UPDATE supplier_listings
  SET stock_quantity = stock_quantity - p_qty,
      updated_at = NOW()
  WHERE id = p_listing_id
    AND stock_quantity >= p_qty
    AND is_deleted = FALSE
    AND is_active = TRUE;

  GET DIAGNOSTICS rows_affected = ROW_COUNT;
  RETURN rows_affected = 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
