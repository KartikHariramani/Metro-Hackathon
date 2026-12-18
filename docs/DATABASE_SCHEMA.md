# UdyogMitra (उद्योगमित्र) — Supabase PostgreSQL Database Schema (`DATABASE_SCHEMA.md`)

> **Database Engine:** Supabase-managed PostgreSQL 15+ with PostGIS & Row Level Security (RLS)  
> **Migrations:** [`database/migrations/001_initial_schema.sql`](../database/migrations/001_initial_schema.sql) & [`002_rls_policies.sql`](../database/migrations/002_rls_policies.sql)

## 1. Relational Tables (14 Core Tables)

1. **`organisations`** — Factories and Suppliers (`id` UUID PK, `type` enum, `location` PostGIS `GEOGRAPHY(POINT, 4326)`, `verification_status`, reliability metrics).
2. **`profiles`** — 1-to-1 with `auth.users(id)` (`role`: `factory | supplier | driver | admin`, `organisation_id` FK).
3. **`supplier_listings`** — Inventory items with `part_number`, `unit_price`, `stock_quantity`, package dimensions, PostGIS `location`, and `last_stock_confirmed_at`.
4. **`part_requests`** — Factory RFQs with `urgency` (`normal | urgent | production_stopping`), `required_by`, and `search_radius_km`.
5. **`quotations`** — Supplier proposals (`UNIQUE (part_request_id, supplier_org_id)`).
6. **`orders`** — Confirmed procurement transactions with `idempotency_key` (`UNIQUE`), snapshotted items/pricing, and `status_history` JSONB.
7. **`drivers`** — Driver profiles, vehicle specs, carrying capacity (`max_weight_kg`, `max_volume_cm3`), and earnings.
8. **`driver_routes`** — Voluntary travel routes with `route_bbox` JSONB, `departure_time`, `max_detour_km`, and remaining capacity.
9. **`deliveries`** — Logistics lifecycle, ranked `offers` JSONB, atomic `assigned_driver_id` (`IS NULL` guard), and hashed 6-digit Pickup/Delivery OTPs.
10. **`notifications`** — Per-user notifications.
11. **`reviews`** — Verified post-order ratings (`UNIQUE (order_id, reviewer_user_id, target_type)`).
12. **`disputes`** — Order/delivery disputes for admin resolution.
13. **`payments`** — Payment intent/invoice tracking.
14. **`audit_logs`** — Immutable admin/security action log.

## 2. Extended Feature Tables (`003`–`008`) & RLS (`009`)
15. **`sos_broadcasts`** (`003`) — Emergency production-stopping part broadcasts.
16. **`sos_responses`** (`003`) — Supplier/factory `"yes_have_it"` / `"no_dont_have_it"` replies.
17. **`sos_notification_log`** (`003`) — WhatsApp/SMS blast audit log.
18. **`driver_locations`** (`004`) — Latest GPS ping per driver for active deliveries.
19. **`delivery_location_pings`** (`004`) — Ping history for route/ETA replay.
20. **`register_scans`** (`005`) — Supplier handwritten register/Excel scan batches.
21. **`borrow_loans`** (`006`) — Inter-factory emergency spare-part borrow-and-replace loans.
22. **`corridor_relays`** (`007`) — Multi-leg corridor relay jobs.
23. **`corridor_relay_legs`** (`007`) — Individual courier/commuter relay legs.
24. **`referrals`** (`008`) — Stakeholder referral tracking.
25. **`referral_rewards`** (`008`) — Referral reward ledger.

## 3. Concurrency & Security
- **Stock Reservation:** Executed via PostgreSQL `SECURITY DEFINER` function `atomic_decrement_stock(p_listing_id, p_qty)` checking `stock_quantity >= p_qty`.
- **Delivery Assignment:** Atomic conditional `UPDATE deliveries ... WHERE id = $1 AND assigned_driver_id IS NULL`.
- **Row Level Security (RLS):** Enabled on all 25 tables across `002_rls_policies.sql` and `009_rls_new_tables.sql` using `auth.uid()`, `current_user_role()`, and `current_user_org_id()`.
