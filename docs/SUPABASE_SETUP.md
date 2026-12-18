# UdyogMitra — Supabase Production & Development Setup Guide (`SUPABASE_SETUP.md`)

1. **Create Supabase Project:** Create separate projects for `udyogmitra-dev` and `udyogmitra-prod` in the Supabase Dashboard.
2. **Select Region:** Choose the region closest to your industrial cluster (e.g., `ap-south-1` Mumbai).
3. **Obtain Project Credentials:** From **Project Settings → API**, copy `Project URL`, `anon/public` key, and `service_role` key (keep `service_role` strictly on `backend/`).
4. **Configure Auth Providers:** Enable Email provider under **Authentication → Providers**.
5. **Email Verification:** Keep email confirmation enabled in production; optionally disable in `dev` for rapid testing.
6. **Redirect URLs:** Under **Authentication → URL Configuration**, add your Vercel production URL (`https://<your-app>.vercel.app/**`) and local URL (`http://localhost:5173/**`).
7. **Apply Database Migrations (in order):** Run in **SQL Editor**:
   - `database/migrations/001_initial_schema.sql`
   - `database/migrations/002_rls_policies.sql`
   - `database/migrations/003_sos_broadcasts.sql`
   - `database/migrations/004_driver_locations.sql`
   - `database/migrations/005_register_scans.sql`
   - `database/migrations/006_borrow_loans.sql`
   - `database/migrations/007_corridor_relay.sql`
   - `database/migrations/008_referral_earn.sql`
   - `database/migrations/009_rls_new_tables.sql`
   *(Note: `000_full_schema.sql` is a combined snapshot of `001`+`002`; do not run both `000` and `001`/`002`.)*
8. **Verify RLS:** Confirm every table in **Table Editor** shows **RLS Enabled**.
9. **Configure Storage Buckets:** Create private buckets (`part-images`, `verification-docs`, `register-scans`) with MIME/size restrictions and signed-URL access.
10. **Verify Connection:** Start `backend/` and call `GET /health` → confirm `"supabaseConfigured": true`.
11. **Bootstrap First Admin:** Register a user via `/register`, then promote in SQL Editor:
    ```sql
    UPDATE profiles SET role = 'admin', verification_status = 'verified' WHERE email = 'admin@yourdomain.in';
    ```
