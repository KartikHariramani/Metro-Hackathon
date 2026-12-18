# UdyogMitra (उद्योगमित्र) — Repository Audit (`REPOSITORY_AUDIT.md`)

> **Audit Date:** 2026-12-18  
> **Audited Commit:** `4061fde` (`main` / `origin/main`)  
> **Remote:** `https://github.com/KartikHariramani/Metro-Hackathon.git`

---

## 1. Current Architecture
UdyogMitra is structured as a modular monolith with independently installable and buildable frontend and backend packages backed by Supabase:
- **`frontend/`**: React 18 + TypeScript + Vite + Tailwind CSS v4 + React Router + Axios + Lucide React + Recharts + `@supabase/supabase-js`.
- **`backend/`**: Node.js + Express 4 + TypeScript + Socket.IO + Zod + Helmet + CORS + Winston + `@supabase/supabase-js`.
- **`database/`**: Supabase PostgreSQL SQL migrations (`000_full_schema.sql`, `001_initial_schema.sql`, `002_rls_policies.sql`, `003`–`008` feature migrations).
- **`docs/`**: Architecture, API, Database, and Roadmap documentation.

## 2. Existing Functionality
- **Authentication & Onboarding:** Supabase Auth registration, login, logout, password recovery, `profiles` + `organisations` + `drivers` onboarding.
- **Core Marketplace & Logistics:** Supplier inventory CRUD + freshness confirmation, geospatial + MPN part search, OCR nameplate adapter, urgent part requests, quotation submission/comparison, transactional `atomic_decrement_stock` order creation, driver route publishing, route-matching engine, atomic delivery acceptance, dual 6-digit OTP pickup/delivery verification, Socket.IO rooms, disputes, reviews, and admin console.
- **Extended Modules (from `div` & PR #1):** SOS Broadcasts (`/api/v1/sos`), Live Driver Tracking (`/api/v1/deliveries/:id/tracking`), Register Photo Scans (`/api/v1/register-scans`), Borrow-Replace Loans (`/api/v1/borrow`), Corridor Relay (`/api/v1/corridor`), Refer & Earn (`/api/v1/referrals`), and `DeliveryPipelineAnimation`.

## 3. Incomplete Functionality & Technical Findings
1. **Missing RLS on Tables from `003`–`008` (High):** `sos_broadcasts`, `sos_responses`, `sos_notification_log`, `driver_locations`, `delivery_location_pings`, `register_scans`, `borrow_loans`, `corridor_relays`, `corridor_relay_legs`, `referrals`, `referral_rewards` lack `ENABLE ROW LEVEL SECURITY` and policies.
2. **Unauthenticated `/uploads` Static Route (Medium):** `backend/src/app.ts` serves uploaded files via `express.static` without `requireAuth`.
3. **Missing `GET /health` Root Alias & Graceful Shutdown (Low/Medium):** Only `/api/v1/health` exists; `server.ts` lacks `SIGTERM`/`SIGINT` graceful shutdown.
4. **Missing SPA Fallback Config for Vercel (Medium):** `frontend/vercel.json` is not present for client-side React Router routes.
5. **Duplicate `IMPLEMENTATION_PLAN.md` at Root (Low):** Exists at both root and `docs/IMPLEMENTATION_PLAN.md`.
6. **Live Supabase Credentials Not Configured Locally:** `.env` files are not present locally (expected for security); live DB & E2E verification requires configuring a non-production Supabase project.

## 4. Recommended Implementation Order
1. Add `database/migrations/009_rls_new_tables.sql` enabling RLS + role/org policies on all `003`–`008` tables.
2. Protect `/uploads` with `requireAuth`, add `GET /health`, and add `SIGTERM`/`SIGINT` graceful shutdown in `backend/src/server.ts`.
3. Add `frontend/vercel.json` SPA rewrite and expand `backend/src/tests/backend.test.ts` to cover all new endpoints and security guards.
4. Complete deployment, Supabase setup, security checklist, and test report documentation.
