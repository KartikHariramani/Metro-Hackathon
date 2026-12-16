# SpareRoute — Development Roadmap & Acceptance Criteria (`DEVELOPMENT_ROADMAP.md`)

> **Methodology:** Incremental, milestone-driven delivery on a MERN modular monolith.  
> **Assumptions:** No fixed calendar dates or team headcounts are assumed. Milestones are ordered strictly by technical dependency so a solo developer or a multi-developer squad can execute them sequentially or parallelize frontend/backend tracks after Milestone 1.

---

## 1. Milestone Dependency Graph

```mermaid
flowchart LR
    M1["M1: Setup & Architecture"] --> M2["M2: Auth & Onboarding"]
    M2 --> M3["M3: Supplier Inventory"]
    M2 --> M6["M6: Driver Onboarding & Matching"]
    M3 --> M4["M4: Factory Search & Requests"]
    M4 --> M5["M5: Quotations & Orders"]
    M5 --> M6
    M6 --> M7["M7: Delivery Tracking & Alerts"]
    M2 --> M8["M8: Admin Dashboard"]
    M5 & M7 & M8 --> M9["M9: Testing, Security & Deploy"]
    M9 --> M10["M10: Pilot & Optimisation"]
```

---

## 2. Detailed Milestones

### Milestone 1: Project Setup and Architecture
- **Dependencies:** None (Greenfield start).
- **Tasks:**
  1. Initialize Git repository (`main`, `develop` branches), `.gitignore`, ESLint, Prettier, and TypeScript configs.
  2. Scaffold `server/` (Express, Mongoose, Socket.IO, Zod/Joi, Helmet, Winston logger, central error handler).
  3. Scaffold `client/` (Vite + React + TypeScript + Tailwind CSS + React Router + Axios instance).
  4. Configure MongoDB Atlas (replica set enabled for transactions) and local `.env.example`.
  5. Create `/api/v1/health` endpoint verifying DB connectivity.
- **Expected Deliverables:** Running local frontend & backend skeleton, CI lint/build workflow, DB connection manager.
- **Testing Requirements:** Health check integration test (`GET /api/v1/health` returns `200 OK`).
- **Definition of Done:** Both apps boot with zero TypeScript/lint errors; health endpoint passes in CI.

### Milestone 2: Authentication and Onboarding
- **Dependencies:** Milestone 1.
- **Tasks:**
  1. Implement `users`, `organisations`, `drivers`, and `auditLogs` Mongoose models.
  2. Build `POST /auth/register`, `login`, `refresh`, `logout`, `verify-otp`, `forgot-password`, `reset-password`.
  3. Implement Argon2id password hashing, JWT access/refresh rotation, and `requireAuth` / `requireRole` / `requireVerified` middleware.
  4. Build Factory/Supplier organisation onboarding (`POST /organisations`) with Cloudinary doc upload and Geocoding adapter.
  5. Build React Auth pages (Login, Register, OTP Verification, Onboarding Wizard, ProtectedRoute).
- **Expected Deliverables:** Complete role-based auth & onboarding flow for Factory, Supplier, and Driver accounts.
- **Testing Requirements:** Unit tests for token rotation & password hashing; integration tests for RBAC (`401`/`403` enforcement).
- **Definition of Done:** Users can register, verify OTP, submit onboarding docs, and stay isolated by role.

### Milestone 3: Supplier Inventory and Catalogue
- **Dependencies:** Milestone 2.
- **Tasks:**
  1. Implement `supplierListings` model with `2dsphere` and text indexes.
  2. Build CRUD endpoints (`/api/v1/supplier/listings`) + `confirm-stock` freshness endpoint.
  3. Implement `cron` job for stale stock reminders (`lastStockConfirmedAt` > 7 days).
  4. Build Supplier Dashboard UI: Inventory table, Add/Edit part modal, stock freshness badges, bulk/quick stock confirmation.
- **Expected Deliverables:** Verified suppliers can publish, update, confirm, and soft-delete spare-part listings.
- **Testing Requirements:** Org-isolation tests (Supplier A cannot edit Supplier B's listing); geospatial/text index verification.
- **Definition of Done:** Listings persist with valid package weight/dimensions and appear in search queries.

### Milestone 4: Factory Search and Part Requests
- **Dependencies:** Milestone 2, Milestone 3.
- **Tasks:**
  1. Implement `GET /api/v1/parts/search` (`$geoNear` + keyword + freshness + reliability sorting).
  2. Implement `POST /api/v1/parts/smart-identify` using Tesseract.js OCR adapter with human-confirmation UX.
  3. Implement `partRequests` model and `/api/v1/part-requests` endpoints (create, list, detail, cancel).
  4. Emit `part_request:new` via Socket.IO to verified suppliers within `searchRadiusKm`.
  5. Build Factory Dashboard UI: Search bar, Smart Part Finder upload, Urgent Request form (`normal`, `urgent`, `production_stopping`).
- **Expected Deliverables:** Factories can search nearby parts, use OCR-assisted lookup, and broadcast urgent requests.
- **Testing Requirements:** Geospatial radius filter tests; urgency sorting tests; OCR fallback handling tests.
- **Definition of Done:** Factory request reaches nearby suppliers in real time and appears on their incoming feed.

### Milestone 5: Quotations and Order Management
- **Dependencies:** Milestone 4.
- **Tasks:**
  1. Implement `quotations` and `orders` models (plus `payments` stub/adapter).
  2. Build quotation submission, comparison, and withdrawal APIs (`/api/v1/part-requests/:id/quotations`).
  3. Build transactional `POST /api/v1/orders` with `idempotencyKey` check and atomic `stockQuantity` decrement.
  4. Build `PATCH /api/v1/orders/:id/status` state machine (`confirmed` → `preparing` → `ready_for_pickup`).
  5. Build Factory Quotation Comparison UI and Supplier Order Fulfilment UI.
- **Expected Deliverables:** End-to-end quotation-to-order conversion with ACID stock protection.
- **Testing Requirements:** Concurrency test (2 simultaneous orders for last 1 item in stock → 1 succeeds, 1 gets `409 INSUFFICIENT_STOCK`); idempotency test.
- **Definition of Done:** Orders snapshot commercial terms accurately and prevent overselling.

### Milestone 6: Driver Onboarding and Route Matching
- **Dependencies:** Milestone 2, Milestone 5.
- **Tasks:**
  1. Implement `driverRoutes` and `deliveries` models.
  2. Build Driver Profile & Route Management APIs (`/api/v1/drivers/*`, `/api/v1/driver-routes/*`).
  3. Implement the **Intelligent Route Matching Engine** (`routeMatchingService.ts`): capacity filter, bounding-box/Haversine/Maps detour calculation, deadline check, scoring, and offer generation.
  4. Implement atomic `POST /api/v1/deliveries/:id/accept` (`assignedDriverId: null` guard) and `reject` / `cancel-assignment`.
  5. Build Driver Dashboard UI: Vehicle onboarding, Publish Route form, Delivery Offers feed with detour & payout breakdown.
- **Expected Deliverables:** Automated matching when orders hit `ready_for_pickup` or drivers publish new routes.
- **Testing Requirements:** Race-condition test (2 drivers accept same delivery simultaneously → 1 succeeds, 1 gets `409`); capacity & detour boundary tests.
- **Definition of Done:** Verified drivers receive ranked offers and can atomically claim deliveries.

### Milestone 7: Delivery Tracking and Notifications
- **Dependencies:** Milestone 6.
- **Tasks:**
  1. Implement OTP generation/hashing on assignment, `confirm-pickup`, and `confirm-delivery` endpoints.
  2. Implement `POST /api/v1/deliveries/:id/location` and Socket.IO `order:<orderId>` live tracking room.
  3. Implement `notifications` model, in-app notification bell, and Email/SMS adapter.
  4. Implement `reviews` submission and `organisations.reliabilityMetrics` / `drivers.ratingAvg` aggregation.
  5. Build Live Order Tracking view (map + timeline + OTP display) and Driver Earnings/History view.
- **Expected Deliverables:** Full OTP-verified chain of custody from supplier counter to factory gate.
- **Testing Requirements:** Invalid OTP rejection tests; privacy test (driver location hidden from unauthorized users).
- **Definition of Done:** Pickup and delivery require valid OTPs; factory can confirm receipt and log downtime saved.

### Milestone 8: Admin Dashboard
- **Dependencies:** Milestone 2 (core), Milestones 5 & 7 (monitoring/disputes).
- **Tasks:**
  1. Build `/api/v1/admin/*` endpoints: pending verifications, org/driver approval/suspension, listing moderation, dispute resolution, platform KPIs.
  2. Implement `disputes` model and user-facing dispute creation endpoint.
  3. Build Admin Console UI: Verification queue with document viewer, Order & Dispute monitor, Downtime & Fulfilment KPI charts.
- **Expected Deliverables:** Operational governance console with full `auditLogs` trail.
- **Testing Requirements:** Non-admin access returns `403 Forbidden`; verification state transitions logged in `auditLogs`.
- **Definition of Done:** Admins can verify suppliers/drivers, moderate listings, and resolve disputes.

### Milestone 9: Testing, Security and Deployment
- **Dependencies:** Milestones 1–8.
- **Tasks:**
  1. Execute full Jest/Supertest backend suite, React Testing Library component tests, and Playwright E2E happy-path + edge-case suite.
  2. Run security audit: NoSQL injection sanitization (`express-mongo-sanitize`), rate-limit verification, CORS lockdown, file-upload MIME/size checks.
  3. Configure production deployment: Vercel/Netlify (Frontend), Render/Railway/AWS EC2 (Backend), MongoDB Atlas M10+ (Automated backups), Sentry error tracking.
- **Expected Deliverables:** Production-deployed staging/release environment with CI/CD pipeline.
- **Testing Requirements:** All 11+ edge cases in `IMPLEMENTATION_PLAN.md` Section 11 pass without regressions.
- **Definition of Done:** Zero critical/high security findings; E2E suite green against staging.

### Milestone 10: Pilot Testing and Optimisation
- **Dependencies:** Milestone 9.
- **Tasks:**
  1. Onboard pilot industrial cluster (e.g., Hingna MIDC suppliers + MIHAN factories + local drivers).
  2. Monitor request-to-match latency, detour estimation accuracy, and stale-stock rates.
  3. Tune route-matching scoring weights and MongoDB query plans based on real pilot telemetry.
- **Expected Deliverables:** Pilot telemetry report and prioritised post-MVP backlog.
- **Testing Requirements:** Load testing on `/parts/search` and route-matching job under simulated peak load.
- **Definition of Done:** Pilot users complete real end-to-end spare-part procurements with verified OTP handoffs.

---

## 3. Project Acceptance Criteria (First Working Release)

The MVP release is accepted **only** when every condition below is demonstrated and verified:

1. **Factory Request Creation:** An authenticated, verified factory can search nearby parts and create a spare-part request (`normal`, `urgent`, or `production_stopping`).
2. **Supplier Inventory Publishing:** A verified supplier can publish, update, and confirm stock on spare-part listings with package weight and dimensions.
3. **Supplier Quotation:** A verified supplier can view nearby open requests and submit a valid quotation.
4. **Quotation Selection & Order Creation:** A factory can compare quotations side-by-side, select one, and create an order with atomic stock deduction and idempotency protection.
5. **Order Lifecycle Tracking:** Both factory and supplier can track order transitions (`confirmed` → `preparing` → `ready_for_pickup` → `in_transit` → `delivered` → `completed`).
6. **Driver Route Publishing:** A verified driver can publish an intended travel route with origin, destination, departure time, max detour, and available capacity.
7. **Route-Based Delivery Matching:** The Route Matching Engine generates ranked delivery offers for compatible drivers when an order is `ready_for_pickup`.
8. **Atomic Delivery Acceptance:** A driver can accept a delivery offer, and concurrent acceptance by a second driver is rejected with `409 Conflict`.
9. **OTP-Verified Pickup & Delivery:** Pickup at the supplier and drop-off at the factory are confirmed via 6-digit OTPs, updating order status and crediting driver earnings.
10. **Strict RBAC & Privacy Enforcement:** Role-based and organisation-based access control is enforced on all endpoints; factory addresses and driver locations are never exposed to unauthorised users.
11. **Failure Resilience:** Payment, notification, or driver cancellation failures never corrupt or delete historical `orders`, `payments`, or `auditLogs`.
