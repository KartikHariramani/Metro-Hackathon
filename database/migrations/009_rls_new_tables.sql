-- UdyogMitra (उद्योगमित्र) — 009_rls_new_tables.sql
-- Enables Row Level Security (RLS) and role/organisation isolation on all tables added in migrations 003-008.

-- 1. Enable RLS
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

-- 2. sos_broadcasts & sos_responses
CREATE POLICY "sos_broadcasts_select" ON sos_broadcasts
  FOR SELECT USING (
    factory_org_id = current_user_org_id()
    OR (current_user_role() IN ('supplier', 'factory') AND status = 'open')
    OR current_user_role() = 'admin'
  );

CREATE POLICY "sos_broadcasts_insert_factory" ON sos_broadcasts
  FOR INSERT WITH CHECK (factory_org_id = current_user_org_id());

CREATE POLICY "sos_responses_select" ON sos_responses
  FOR SELECT USING (
    responding_org_id = current_user_org_id()
    OR EXISTS (
      SELECT 1 FROM sos_broadcasts sb
      WHERE sb.id = sos_responses.sos_broadcast_id AND sb.factory_org_id = current_user_org_id()
    )
    OR current_user_role() = 'admin'
  );

CREATE POLICY "sos_notification_log_admin_only" ON sos_notification_log
  FOR SELECT USING (current_user_role() = 'admin');

-- 3. driver_locations & delivery_location_pings (strictly restricted to assigned driver, order parties, or admin)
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

-- 4. register_scans & parsed_register_items (supplier org owner or admin)
CREATE POLICY "register_scans_supplier_or_admin" ON register_scans
  FOR ALL USING (supplier_org_id = current_user_org_id() OR current_user_role() = 'admin');

CREATE POLICY "parsed_register_items_supplier_or_admin" ON parsed_register_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM register_scans rs
      WHERE rs.id = parsed_register_items.register_scan_id AND rs.supplier_org_id = current_user_org_id()
    )
    OR current_user_role() = 'admin'
  );

-- 5. borrow_loans & upi_holds (borrower or lender factory org or admin)
CREATE POLICY "borrow_loans_parties_or_admin" ON borrow_loans
  FOR SELECT USING (
    borrower_org_id = current_user_org_id()
    OR lender_org_id = current_user_org_id()
    OR current_user_role() = 'admin'
  );

CREATE POLICY "upi_holds_parties_or_admin" ON upi_holds
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM borrow_loans bl
      WHERE bl.id = upi_holds.borrow_loan_id
        AND (bl.borrower_org_id = current_user_org_id() OR bl.lender_org_id = current_user_org_id())
    )
    OR current_user_role() = 'admin'
  );

-- 6. commuter_couriers & relay_legs
CREATE POLICY "commuter_couriers_own_or_admin" ON commuter_couriers
  FOR ALL USING (user_id = auth.uid() OR current_user_role() = 'admin');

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

-- 7. referrals, priority_credits & commissions (own user/org or admin)
CREATE POLICY "referrals_own_or_admin" ON referrals
  FOR SELECT USING (
    referrer_user_id = auth.uid()
    OR referred_user_id = auth.uid()
    OR current_user_role() = 'admin'
  );

CREATE POLICY "priority_credits_org_or_admin" ON priority_credits
  FOR SELECT USING (org_id = current_user_org_id() OR current_user_role() = 'admin');

CREATE POLICY "commissions_own_or_admin" ON commissions
  FOR SELECT USING (referrer_user_id = auth.uid() OR current_user_role() = 'admin');
