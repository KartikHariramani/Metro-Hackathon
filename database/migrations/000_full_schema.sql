-- UdyogMitra (उद्योगमित्र) — 000_full_schema.sql
-- COMBINED: All migrations (001–008) in one file.
-- Paste this entire file into Supabase SQL Editor and click Run ONCE.
-- Safe to re-run: uses IF NOT EXISTS and EXCEPTION WHEN duplicate_object guards.

-- ============================================
-- 001_initial_schema.sql
-- ============================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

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

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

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

-- ============================================
-- 002_rls_policies.sql
-- ============================================
CREATE OR REPLACE FUNCTION current_user_role()
RETURNS user_role AS $$
  SELECT role FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION current_user_org_id()
RETURNS UUID AS $$
  SELECT organisation_id FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE part_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON profiles;
CREATE POLICY "profiles_select_own_or_admin" ON profiles
  FOR SELECT USING (id = auth.uid() OR current_user_role() = 'admin');

DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own" ON profiles
  FOR UPDATE USING (id = auth.uid());

DROP POLICY IF EXISTS "orgs_select_verified_or_own_or_admin" ON organisations;
CREATE POLICY "orgs_select_verified_or_own_or_admin" ON organisations
  FOR SELECT USING (
    verification_status = 'verified'
    OR id = current_user_org_id()
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "orgs_insert_authenticated" ON organisations;
CREATE POLICY "orgs_insert_authenticated" ON organisations
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "orgs_update_own_or_admin" ON organisations;
CREATE POLICY "orgs_update_own_or_admin" ON organisations
  FOR UPDATE USING (id = current_user_org_id() OR current_user_role() = 'admin');

DROP POLICY IF EXISTS "listings_select_active_or_owner_or_admin" ON supplier_listings;
CREATE POLICY "listings_select_active_or_owner_or_admin" ON supplier_listings
  FOR SELECT USING (
    (is_active = TRUE AND is_deleted = FALSE AND moderation_status = 'approved')
    OR supplier_org_id = current_user_org_id()
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "listings_modify_owner_supplier" ON supplier_listings;
CREATE POLICY "listings_modify_owner_supplier" ON supplier_listings
  FOR ALL USING (supplier_org_id = current_user_org_id() OR current_user_role() = 'admin');

DROP POLICY IF EXISTS "requests_select_factory_supplier_admin" ON part_requests;
CREATE POLICY "requests_select_factory_supplier_admin" ON part_requests
  FOR SELECT USING (
    factory_org_id = current_user_org_id()
    OR (current_user_role() = 'supplier' AND status IN ('open', 'quoted'))
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "requests_insert_factory" ON part_requests;
CREATE POLICY "requests_insert_factory" ON part_requests
  FOR INSERT WITH CHECK (factory_org_id = current_user_org_id());

DROP POLICY IF EXISTS "quotations_select_parties_or_admin" ON quotations;
CREATE POLICY "quotations_select_parties_or_admin" ON quotations
  FOR SELECT USING (
    supplier_org_id = current_user_org_id()
    OR EXISTS (
      SELECT 1 FROM part_requests pr
      WHERE pr.id = quotations.part_request_id AND pr.factory_org_id = current_user_org_id()
    )
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "quotations_insert_supplier" ON quotations;
CREATE POLICY "quotations_insert_supplier" ON quotations
  FOR INSERT WITH CHECK (supplier_org_id = current_user_org_id());

DROP POLICY IF EXISTS "orders_select_parties_or_admin" ON orders;
CREATE POLICY "orders_select_parties_or_admin" ON orders
  FOR SELECT USING (
    factory_org_id = current_user_org_id()
    OR supplier_org_id = current_user_org_id()
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "drivers_select_own_or_admin" ON drivers;
CREATE POLICY "drivers_select_own_or_admin" ON drivers
  FOR SELECT USING (user_id = auth.uid() OR current_user_role() = 'admin');

DROP POLICY IF EXISTS "driver_routes_own_or_admin" ON driver_routes;
CREATE POLICY "driver_routes_own_or_admin" ON driver_routes
  FOR ALL USING (
    EXISTS (SELECT 1 FROM drivers d WHERE d.id = driver_routes.driver_id AND d.user_id = auth.uid())
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "deliveries_select_authorized" ON deliveries;
CREATE POLICY "deliveries_select_authorized" ON deliveries
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM drivers d WHERE d.id = deliveries.assigned_driver_id AND d.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM orders o WHERE o.id = deliveries.order_id
        AND (o.factory_org_id = current_user_org_id() OR o.supplier_org_id = current_user_org_id())
    )
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "notifications_own_only" ON notifications;
CREATE POLICY "notifications_own_only" ON notifications
  FOR ALL USING (user_id = auth.uid());

DROP POLICY IF EXISTS "disputes_parties_or_admin" ON disputes;
CREATE POLICY "disputes_parties_or_admin" ON disputes
  FOR SELECT USING (raised_by_user_id = auth.uid() OR current_user_role() = 'admin');

DROP POLICY IF EXISTS "payments_org_or_admin" ON payments;
CREATE POLICY "payments_org_or_admin" ON payments
  FOR SELECT USING (payer_org_id = current_user_org_id() OR current_user_role() = 'admin');

DROP POLICY IF EXISTS "audit_logs_admin_only" ON audit_logs;
CREATE POLICY "audit_logs_admin_only" ON audit_logs
  FOR SELECT USING (current_user_role() = 'admin');

-- ============================================
-- 003_sos_broadcasts.sql
-- ============================================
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

-- ============================================
-- 004_driver_locations.sql
-- ============================================
DO $$ BEGIN
  CREATE TYPE location_source AS ENUM ('gps', 'manual');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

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

CREATE TABLE IF NOT EXISTS delivery_location_pings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id UUID NOT NULL REFERENCES deliveries(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_delivery_location_pings_delivery ON delivery_location_pings (delivery_id, recorded_at DESC);

-- ============================================
-- 005_register_scans.sql
-- ============================================
DO $$ BEGIN
  CREATE TYPE register_scan_status AS ENUM ('uploaded', 'parsing', 'parsed', 'reviewed', 'published', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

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

-- ============================================
-- 006_borrow_loans.sql
-- ============================================
DO $$ BEGIN
  CREATE TYPE borrow_status AS ENUM ('requested', 'approved', 'active', 'returned', 'overdue', 'cancelled', 'disputed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE upi_hold_status AS ENUM ('held', 'released', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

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
  due_at TIMESTAMPTZ NOT NULL,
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

-- ============================================
-- 007_corridor_relay.sql
-- ============================================
DO $$ BEGIN
  CREATE TYPE delivery_tier AS ENUM ('tier1_midc', 'tier2_corridor');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE courier_status AS ENUM ('registered', 'verified', 'active', 'suspended', 'offline');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE relay_leg_status AS ENUM ('at_hub', 'in_transit_bus', 'at_drop_hub', 'last_mile', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS delivery_tier delivery_tier;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS tier1_runner_type TEXT CHECK (tier1_runner_type IN ('security_peon', 'midc_runner', 'own_bike'));
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS tier1_runner_name TEXT;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS hub_pickup TEXT CHECK (hub_pickup IN ('chhatrapati_square'));
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS hub_dropoff TEXT CHECK (hub_dropoff IN ('butibori_stop'));
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS commuter_courier_id UUID;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS corridor_route TEXT DEFAULT 'Chhatrapati Square → Butibori/MIHAN';
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS handling_fee_paise INTEGER DEFAULT 0;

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

-- ============================================
-- 008_referral_earn.sql
-- ============================================
DO $$ BEGIN
  CREATE TYPE referral_status AS ENUM ('pending', 'completed', 'paid');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE credit_type AS ENUM ('emergency_restart_credit', 'priority_credit', 'commission_credit');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE commission_status AS ENUM ('earned', 'paid');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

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

-- ============================================
-- RLS Policies for Extended Feature Tables (003-008)
-- ============================================
ALTER TABLE sos_broadcasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE sos_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE sos_notification_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_location_pings ENABLE ROW LEVEL SECURITY;
ALTER TABLE register_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE parsed_register_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE borrow_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE upi_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE commuter_couriers ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay_legs ENABLE ROW LEVEL SECURITY;
ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE priority_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE commissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sos_broadcasts_select" ON sos_broadcasts;
CREATE POLICY "sos_broadcasts_select" ON sos_broadcasts
  FOR SELECT USING (
    factory_org_id = current_user_org_id()
    OR (current_user_role() IN ('supplier', 'factory') AND status = 'open')
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "sos_broadcasts_insert_factory" ON sos_broadcasts;
CREATE POLICY "sos_broadcasts_insert_factory" ON sos_broadcasts
  FOR INSERT WITH CHECK (factory_org_id = current_user_org_id());

DROP POLICY IF EXISTS "sos_responses_select" ON sos_responses;
CREATE POLICY "sos_responses_select" ON sos_responses
  FOR SELECT USING (
    responding_org_id = current_user_org_id()
    OR EXISTS (
      SELECT 1 FROM sos_broadcasts sb
      WHERE sb.id = sos_responses.sos_broadcast_id AND sb.factory_org_id = current_user_org_id()
    )
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "sos_notification_log_admin_only" ON sos_notification_log;
CREATE POLICY "sos_notification_log_admin_only" ON sos_notification_log
  FOR SELECT USING (current_user_role() = 'admin');

DROP POLICY IF EXISTS "driver_locations_authorized" ON driver_locations;
CREATE POLICY "driver_locations_authorized" ON driver_locations
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM drivers d WHERE d.id = driver_locations.driver_id AND d.user_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM deliveries del
      JOIN orders o ON o.id = del.order_id
      WHERE del.id = driver_locations.order_id
        AND (o.factory_org_id = current_user_org_id() OR o.supplier_org_id = current_user_org_id())
    )
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "delivery_pings_authorized" ON delivery_location_pings;
CREATE POLICY "delivery_pings_authorized" ON delivery_location_pings
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM drivers d WHERE d.id = delivery_location_pings.driver_id AND d.user_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM deliveries del
      JOIN orders o ON o.id = del.order_id
      WHERE del.id = delivery_location_pings.delivery_id
        AND (o.factory_org_id = current_user_org_id() OR o.supplier_org_id = current_user_org_id())
    )
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "register_scans_supplier_or_admin" ON register_scans;
CREATE POLICY "register_scans_supplier_or_admin" ON register_scans
  FOR ALL USING (supplier_org_id = current_user_org_id() OR current_user_role() = 'admin');

DROP POLICY IF EXISTS "parsed_register_items_supplier_or_admin" ON parsed_register_items;
CREATE POLICY "parsed_register_items_supplier_or_admin" ON parsed_register_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM register_scans rs
      WHERE rs.id = parsed_register_items.register_scan_id AND rs.supplier_org_id = current_user_org_id()
    )
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "borrow_loans_parties_or_admin" ON borrow_loans;
CREATE POLICY "borrow_loans_parties_or_admin" ON borrow_loans
  FOR SELECT USING (
    borrower_org_id = current_user_org_id()
    OR lender_org_id = current_user_org_id()
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "upi_holds_parties_or_admin" ON upi_holds;
CREATE POLICY "upi_holds_parties_or_admin" ON upi_holds
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM borrow_loans bl
      WHERE bl.id = upi_holds.borrow_loan_id
        AND (bl.borrower_org_id = current_user_org_id() OR bl.lender_org_id = current_user_org_id())
    )
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "commuter_couriers_own_or_admin" ON commuter_couriers;
CREATE POLICY "commuter_couriers_own_or_admin" ON commuter_couriers
  FOR ALL USING (user_id = auth.uid() OR current_user_role() = 'admin');

DROP POLICY IF EXISTS "relay_legs_authorized" ON relay_legs;
CREATE POLICY "relay_legs_authorized" ON relay_legs
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM commuter_couriers cc WHERE cc.id = relay_legs.handled_by AND cc.user_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM deliveries del
      JOIN orders o ON o.id = del.order_id
      WHERE del.id = relay_legs.delivery_id
        AND (o.factory_org_id = current_user_org_id() OR o.supplier_org_id = current_user_org_id())
    )
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "referrals_own_or_admin" ON referrals;
CREATE POLICY "referrals_own_or_admin" ON referrals
  FOR SELECT USING (
    referrer_user_id = auth.uid()
    OR referred_user_id = auth.uid()
    OR current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "priority_credits_org_or_admin" ON priority_credits;
CREATE POLICY "priority_credits_org_or_admin" ON priority_credits
  FOR SELECT USING (org_id = current_user_org_id() OR current_user_role() = 'admin');

DROP POLICY IF EXISTS "commissions_own_or_admin" ON commissions;
CREATE POLICY "commissions_own_or_admin" ON commissions
  FOR SELECT USING (referrer_user_id = auth.uid() OR current_user_role() = 'admin');

ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS pickup_otp_expires_at TIMESTAMPTZ;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS delivery_otp_expires_at TIMESTAMPTZ;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS pickup_otp_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS delivery_otp_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS pickup_otp_locked_until TIMESTAMPTZ;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS delivery_otp_locked_until TIMESTAMPTZ;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS pickup_verified_at TIMESTAMPTZ;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS delivery_verified_at TIMESTAMPTZ;

-- ============================================
-- Done. All tables, enums, indexes, RLS policies, and functions created.
-- ============================================
