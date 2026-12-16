-- UdyogMitra (उद्योगमित्र) — 002_rls_policies.sql
-- Enables Row Level Security (RLS) across all sensitive tables and enforces role/org isolation.

-- Helper functions
CREATE OR REPLACE FUNCTION current_user_role()
RETURNS user_role AS $$
  SELECT role FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION current_user_org_id()
RETURNS UUID AS $$
  SELECT organisation_id FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Enable RLS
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

-- 1. profiles
CREATE POLICY "profiles_select_own_or_admin" ON profiles
  FOR SELECT USING (id = auth.uid() OR current_user_role() = 'admin');

CREATE POLICY "profiles_update_own" ON profiles
  FOR UPDATE USING (id = auth.uid());

-- 2. organisations
CREATE POLICY "orgs_select_verified_or_own_or_admin" ON organisations
  FOR SELECT USING (
    verification_status = 'verified'
    OR id = current_user_org_id()
    OR current_user_role() = 'admin'
  );

CREATE POLICY "orgs_insert_authenticated" ON organisations
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "orgs_update_own_or_admin" ON organisations
  FOR UPDATE USING (id = current_user_org_id() OR current_user_role() = 'admin');

-- 3. supplier_listings
CREATE POLICY "listings_select_active_or_owner_or_admin" ON supplier_listings
  FOR SELECT USING (
    (is_active = TRUE AND is_deleted = FALSE AND moderation_status = 'approved')
    OR supplier_org_id = current_user_org_id()
    OR current_user_role() = 'admin'
  );

CREATE POLICY "listings_modify_owner_supplier" ON supplier_listings
  FOR ALL USING (supplier_org_id = current_user_org_id() OR current_user_role() = 'admin');

-- 4. part_requests
CREATE POLICY "requests_select_factory_supplier_admin" ON part_requests
  FOR SELECT USING (
    factory_org_id = current_user_org_id()
    OR (current_user_role() = 'supplier' AND status IN ('open', 'quoted'))
    OR current_user_role() = 'admin'
  );

CREATE POLICY "requests_insert_factory" ON part_requests
  FOR INSERT WITH CHECK (factory_org_id = current_user_org_id());

-- 5. quotations
CREATE POLICY "quotations_select_parties_or_admin" ON quotations
  FOR SELECT USING (
    supplier_org_id = current_user_org_id()
    OR EXISTS (
      SELECT 1 FROM part_requests pr
      WHERE pr.id = quotations.part_request_id AND pr.factory_org_id = current_user_org_id()
    )
    OR current_user_role() = 'admin'
  );

CREATE POLICY "quotations_insert_supplier" ON quotations
  FOR INSERT WITH CHECK (supplier_org_id = current_user_org_id());

-- 6. orders
CREATE POLICY "orders_select_parties_or_admin" ON orders
  FOR SELECT USING (
    factory_org_id = current_user_org_id()
    OR supplier_org_id = current_user_org_id()
    OR current_user_role() = 'admin'
  );

-- 7. drivers & driver_routes
CREATE POLICY "drivers_select_own_or_admin" ON drivers
  FOR SELECT USING (user_id = auth.uid() OR current_user_role() = 'admin');

CREATE POLICY "driver_routes_own_or_admin" ON driver_routes
  FOR ALL USING (
    EXISTS (SELECT 1 FROM drivers d WHERE d.id = driver_routes.driver_id AND d.user_id = auth.uid())
    OR current_user_role() = 'admin'
  );

-- 8. deliveries (strictly hide from unrelated users)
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

-- 9. notifications
CREATE POLICY "notifications_own_only" ON notifications
  FOR ALL USING (user_id = auth.uid());

-- 10. disputes & payments & audit_logs
CREATE POLICY "disputes_parties_or_admin" ON disputes
  FOR SELECT USING (raised_by_user_id = auth.uid() OR current_user_role() = 'admin');

CREATE POLICY "payments_org_or_admin" ON payments
  FOR SELECT USING (payer_org_id = current_user_org_id() OR current_user_role() = 'admin');

CREATE POLICY "audit_logs_admin_only" ON audit_logs
  FOR SELECT USING (current_user_role() = 'admin');
