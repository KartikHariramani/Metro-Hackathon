# SpareRoute — Master Implementation Plan (`IMPLEMENTATION_PLAN.md`)

> **Project:** SpareRoute — *The Missing Spare Part*  
> **Stack:** MERN (MongoDB + Mongoose, Express.js, React.js + TypeScript + Tailwind CSS, Node.js + Socket.IO)  
> **Architecture:** Modular Monolith  
> **Repository Status:** Inspection of `c:\Users\Kamal\Desktop\Metro-Hackathon` confirmed an empty directory (no `.git`, no `package.json`, no existing source files). This document and its companion specifications are authored as a **greenfield implementation blueprint**.

### Companion Deliverables
- [DATABASE_SCHEMA.md](file:///c:/Users/Kamal/Desktop/Metro-Hackathon/DATABASE_SCHEMA.md) — Complete 14-collection MongoDB schema, indexes, and JSON examples.
- [API_DOCUMENTATION.md](file:///c:/Users/Kamal/Desktop/Metro-Hackathon/API_DOCUMENTATION.md) — Endpoint-by-endpoint REST API specification across 15 modules.
- [SYSTEM_ARCHITECTURE.md](file:///c:/Users/Kamal/Desktop/Metro-Hackathon/SYSTEM_ARCHITECTURE.md) — System architecture, 6 Mermaid diagrams, Socket.IO events, and integration matrix.
- [DEVELOPMENT_ROADMAP.md](file:///c:/Users/Kamal/Desktop/Metro-Hackathon/DEVELOPMENT_ROADMAP.md) — 10-milestone execution plan, dependencies, and acceptance criteria.

---

## SECTION 1: Product Requirements

### 1.1 Project Introduction & Problem Statement
When a critical industrial component (bearing, sensor, belt, motor, or valve) fails, an entire factory production line can halt, costing thousands of rupees per hour in unplanned downtime. Often, the exact replacement part sits in stock at a nearby supplier, dealer, or neighbouring industrial zone—but maintenance teams rely on fragmented phone calls, personal contacts, and ad-hoc transport, losing hours before locating and receiving the part.

### 1.2 Proposed Solution & Product Vision
**SpareRoute** is a unified B2B industrial spare-parts discovery, procurement, and route-matched delivery platform built on the MERN stack. It connects **Factories**, **Local Suppliers**, and **Local Drivers** already travelling along compatible corridors to turn idle regional inventory and spare vehicle capacity into rapid, verifiable emergency logistics.

### 1.3 Main Objectives
1. Reduce spare-part discovery-to-order time from hours to minutes via geospatial + part-number search and urgent request broadcasting.
2. Provide transparent quotation comparison (price, prep time, supplier reliability, stock freshness).
3. Match urgent deliveries to verified local drivers whose existing journeys pass near the supplier and factory, minimising detour distance and delivery cost.
4. Enforce end-to-end accountability via organisation verification, atomic stock reservation, and OTP-verified chain of custody.

### 1.4 Target Users & Stakeholder Analysis

| Stakeholder | Primary Pain Point | Core Needs on SpareRoute | Platform Benefit |
| :--- | :--- | :--- | :--- |
| **Factories / Maintenance Teams** | Unplanned line stoppages; opaque local stock; slow courier delivery. | Fast part search, urgent RFQ broadcast, reliable quotes, live ETA & OTP-verified delivery. | Minimised production downtime and verifiable procurement trail. |
| **Local Suppliers** | Idle inventory; missed urgent local buyers; manual phone quoting. | Simple catalog management, instant RFQ alerts, quick quoting, no need to maintain own fleet. | Higher inventory turnover and zero-fleet local fulfilment. |
| **Local Drivers / Delivery Partners** | Empty return trips or underutilised vehicle space. | Publish intended route, see low-detour paid offers, fast OTP handoffs, transparent earnings. | Incremental income on existing journeys. |
| **Platform Administrators** | Fraudulent listings, unverified drivers, order disputes. | Verification queue, listing moderation, dispute resolution, audit logs, KPI telemetry. | Trust, safety, and operational governance. |

### 1.5 Unique Selling Proposition & Core Differentiators
- **Route-Based Delivery Matching:** Unlike standard on-demand couriers that dispatch dedicated empty vehicles, SpareRoute matches deliveries to drivers *already travelling* along compatible industrial corridors (e.g., Hingna MIDC → MIHAN).
- **Industrial-First Data Model:** Built around part numbers, OEM equivalents, urgency tiers (`normal`, `urgent`, `production_stopping`), inventory freshness, and package weight/dimensions.

### 1.6 MVP Boundaries & Excluded Features
- **Included in MVP:** Role-based onboarding & admin verification, supplier inventory CRUD + freshness confirmation, geospatial + keyword search, Tesseract.js OCR-assisted part lookup (human-verified), urgent part requests, quotation comparison, transactional order creation, single-stop route-matching engine, OTP pickup/delivery, Socket.IO notifications, dispute logging.
- **Excluded from First Release (Post-MVP):** Multi-stop route chaining/VRP optimisation, automated ERP/SAP inventory sync, automated AI compatibility guarantees, dynamic surge pricing, in-app automated driver bank payouts (settled via batch/manual reconciliation in MVP), native iOS/Android apps (responsive web app in MVP).

---

## SECTION 2: Functional Requirements

### A. Authentication & Onboarding
1. **Registration (`POST /auth/register`):**
   - *Purpose:* Create account for `factory`, `supplier`, or `driver`.
   - *Interaction & Frontend:* Role selector + form with password strength meter; redirects to OTP verification.
   - *Backend & DB:* Hash password with Argon2id; insert `users` (`verificationStatus: "unverified"`); send 6-digit OTP.
   - *Validation & Errors:* Valid email, E.164 phone, min 8-char strong password; `409 EMAIL_OR_PHONE_EXISTS`.
   - *Acceptance Criteria:* User receives OTP, cannot access protected dashboards until verified.
2. **Login, Token Refresh & Logout:**
   - *Backend & DB:* Verify password; issue 15m Access JWT + 7d HttpOnly Refresh Cookie (hashed in `users.refreshTokenHash`). Logout clears hash & cookie.
3. **Password Reset & Email/Mobile Verification:**
   - *Backend & DB:* Time-limited hashed reset/OTP tokens (10-min expiry); rate-limited to prevent brute force.
4. **Role-Based Onboarding & Account Verification:**
   - *Interaction:* Factory/Supplier submits `organisations` profile + GST/registration docs; Driver submits `drivers` profile + DL/RC docs.
   - *Backend & DB:* Stores docs in Cloudinary, geocodes address, sets `verificationStatus: "pending"`. Admin approval transitions to `"verified"`.

### B. Factory Dashboard
1. **Dashboard Overview:** Active urgent requests, pending quotations count, in-transit orders, and total downtime saved KPI.
2. **Spare-Part Search & Smart Part Finder:**
   - *Frontend:* Search bar + category/radius filters + optional nameplate image upload.
   - *Backend & DB:* `$geoNear` + MongoDB text search on `supplierListings` (`isActive: true, stockQuantity > 0`).
   - *Acceptance Criteria:* Results display distance, unit price, stock freshness badge, and supplier reliability score.
3. **Part Request Creation & Urgency Selection:**
   - *Interaction:* Select urgency (`normal`, `urgent`, `production_stopping`), quantity, `requiredBy` deadline, and `searchRadiusKm`.
   - *Backend & DB:* Inserts `partRequests` (`status: "open"`), queries nearby verified suppliers, emits `part_request:new` via Socket.IO.
4. **Quotation Comparison & Procurement Approval:**
   - *Frontend:* Side-by-side table comparing `unitPrice`, `estimatedPrepMinutes`, `isAlternativePart` flag, and supplier `reliabilityMetrics`.
   - *Backend & DB:* `POST /orders` runs MongoDB transaction: checks `idempotencyKey`, decrements `supplierListings.stockQuantity` atomically, marks quotation `accepted`, rejects others, creates `orders`.
5. **Order Tracking & History:** Live timeline (`statusHistory`), Socket.IO map updates when driver is `in_transit`, Delivery OTP display, and post-completion downtime-saved input.

### C. Supplier Dashboard
1. **Registration & Business Verification:** Organisation profile + GST/Shop Act document upload.
2. **Inventory Management (Add/Edit/Delete/Stock/Price):**
   - *Validation:* `unitPrice >= 0`, `stockQuantity >= 0`, `packageWeightKg > 0`, `packageDimensionsCm` required for driver capacity matching.
   - *DB:* Soft delete (`isDeleted: true`); updating stock refreshes `lastStockConfirmedAt`.
3. **Incoming Requests & Quotation Submission:**
   - *Frontend:* Real-time feed sorted by urgency (`production_stopping` first).
   - *Backend & DB:* `POST /part-requests/:id/quotations` enforces 1 active quote per supplier per request (`409 DUPLICATE_QUOTATION`).
4. **Order Management & Sales Analytics:** Transition `confirmed` → `preparing` → `ready_for_pickup` (which triggers driver matching); view Pickup OTP to hand over to driver; view fulfilled order revenue & average response time.

### D. Driver Dashboard
1. **Driver Registration, Identity Verification & Vehicle Details:** Submit `vehicleType`, `vehicleRegistrationNo`, `licenseNumber`, `licenseExpiry`, `maxWeightKg`, `maxVolumeCm3`, and verification docs.
2. **Capacity & Route Availability:** Toggle `isAvailable`; publish `driverRoutes` with origin, destination, `departureTime`, `estimatedArrivalTime`, `maxDetourKm`, and available weight/volume.
3. **Delivery Opportunities & Accept/Reject:**
   - *Frontend:* Offer cards showing general pickup/dropoff zones, `detourKm`, `additionalMinutes`, `payoutAmount`, and countdown timer.
   - *Backend & DB:* `POST /deliveries/:id/accept` uses atomic `findOneAndUpdate` (`assignedDriverId: null`) to prevent double-booking (`409 DELIVERY_ALREADY_ASSIGNED`).
4. **Pickup & Delivery Confirmation:** Driver enters 6-digit Pickup OTP at supplier and 6-digit Delivery OTP (+ optional photo) at factory.
5. **Earnings Dashboard & Delivery History:** Displays `completedDeliveriesCount`, `totalEarnings`, and per-delivery payout ledger.

### E. Admin Dashboard
1. **User, Supplier & Driver Verification:** Queue of `pending` organisations and drivers with document preview; approve/reject/suspend actions recorded in `auditLogs`.
2. **Inventory Moderation:** Flag or remove non-compliant/counterfeit `supplierListings`.
3. **Order Monitoring & Dispute Resolution:** View all orders, intervene on `disputed` orders, record `resolutionNotes`, and close disputes.
4. **Reports, Analytics & Platform Configuration:** Track request-to-match time, fulfilment rate, and downtime avoided.

---

## SECTION 3: System Architecture

For full architectural details and all 6 Mermaid diagrams (Overall System Architecture, User Authentication Flow, Spare-Part Request Workflow, Supplier Quotation & Order Workflow, Driver Route-Matching Workflow, and Complete Order Lifecycle), see [SYSTEM_ARCHITECTURE.md](file:///c:/Users/Kamal/Desktop/Metro-Hackathon/SYSTEM_ARCHITECTURE.md).

### Summary of Core Architectural Rules
- **Modular Monolith:** Single Express + Socket.IO server process; zero microservices overhead for MVP.
- **Middleware Pipeline:** `helmet` → `cors` → `express.json({ limit: '1mb' })` → `mongoSanitize` → `rateLimiter` → `verifyJwt` → `requireRole(...)` → `requireVerified` → `validateRequest(zodSchema)` → Controller → Service → Central `errorHandler`.
- **External Integrations:** Maps/Geocoding (`MapsProviderAdapter`), Cloudinary (`StorageAdapter`), Email/SMS (`NotificationAdapter`), Tesseract.js (`OcrAdapter`), and optional Payment Gateway (`PaymentProviderAdapter`).

---

## SECTION 4: Database Design

The complete MongoDB schema for all 14 collections (`users`, `organisations`, `supplierListings`, `partRequests`, `quotations`, `orders`, `drivers`, `driverRoutes`, `deliveries`, `notifications`, `reviews`, `disputes`, `payments`, `auditLogs`) is specified in [DATABASE_SCHEMA.md](file:///c:/Users/Kamal/Desktop/Metro-Hackathon/DATABASE_SCHEMA.md).

### Key Integrity Mechanisms
- **Geospatial Queries:** `2dsphere` indexes on `organisations.location`, `supplierListings.location`, `partRequests.deliveryLocation`, and `driverRoutes.originLocation`/`destinationLocation` using `[lng, lat]` WGS84 coordinates.
- **Stock Concurrency:** Multi-document ACID transaction + conditional `stockQuantity: { $gte: qty }` decrement prevents overselling.
- **Soft Deletion:** `isDeleted` + `deletedAt` on `users`, `organisations`, `supplierListings`, `drivers` preserves order/audit history.

---

## SECTION 5: API Documentation

The complete `/api/v1` REST specification across all 15 modules is documented in [API_DOCUMENTATION.md](file:///c:/Users/Kamal/Desktop/Metro-Hackathon/API_DOCUMENTATION.md).

- **Standard Envelope:** `{ success, message, data, meta? }` for success; `{ success: false, error: { code, message, details }, requestId }` for errors.
- **Provider-Agnostic Markers:** Payment gateway webhooks and Maps routing APIs are isolated behind adapter interfaces so provider selection can be finalised without altering core controllers.

---

## SECTION 6: Intelligent Route Matching Engine

### 6.1 Inputs
- **Driver Route:** `originLocation` ($O$), `destinationLocation` ($D$), `departureTime`, `estimatedArrivalTime`, `maxDetourKm`, `availableWeightKg`, `availableVolumeCm3`, `driver.vehicleType`, `driver.ratingAvg`.
- **Delivery Task:** `pickupLocation` ($P$), `dropoffLocation` ($F$), `packageWeightKg`, `packageVolumeCm3`, `requiredBy`.

### 6.2 Algorithm Design (10-Step Pipeline)
1. **Eligible Driver Query:** Find `drivers` where `verificationStatus === "verified"`, `isAvailable === true`, `isDeleted === false`.
2. **Route & Capacity Filter:** Find `driverRoutes` for those drivers where `status` in `["scheduled", "active"]`, `availableWeightKg >= packageWeightKg`, `availableVolumeCm3 >= packageVolumeCm3`, and `departureTime` is within an acceptable window before `requiredBy`.
3. **Bounding-Box / Corridor Pre-Filter:** Expand `routeBoundingBox` by `maxDetourKm` (converted to ~degrees: `maxDetourKm / 111`) and verify both $P$ and $F$ fall inside. (Prevents matching unrelated cities.)
4. **Baseline vs. Detour Distance Calculation:**
   - Compute baseline route distance: $D_{\text{base}} = \text{dist}(O, D)$
   - Compute 3-leg delivery route distance: $D_{\text{with}} = \text{dist}(O, P) + \text{dist}(P, F) + \text{dist}(F, D)$
   - Additional detour distance: $\Delta D = D_{\text{with}} - D_{\text{base}}$
   - *MVP:* Haversine distance $\times 1.35$ road-tortuosity factor for fast pre-screening, followed by `MapsProviderAdapter.getRouteMatrix()` for top candidates.
5. **Detour Constraint Check:** Reject if $\Delta D > \text{route.maxDetourKm}$.
6. **Additional Time & ETA Check:**
   - Estimate $\Delta T = (\Delta D / v_{\text{avg}}) \times 60 + T_{\text{handoff}}$ (e.g., $v_{\text{avg}} = 30\text{ km/h}$ urban industrial, $T_{\text{handoff}} = 10\text{ min}$).
   - Estimate arrival at factory: $\text{ETA}_F = \max(\text{now}, \text{departureTime}) + \text{travelTime}(O \to P \to F)$.
   - Reject if $\text{ETA}_F > \text{requiredBy}$.
7. **Driver Ranking Score (0–100):**
   $$\text{Score} = 50 \cdot \left(1 - \frac{\Delta D}{\text{maxDetourKm}}\right) + 30 \cdot \text{TimeMarginScore} + 20 \cdot \left(\frac{\text{ratingAvg}}{5}\right)$$
8. **Offer Generation:** Select top 3 ranked drivers, compute `payoutAmount = baseFee + (detourKm * perKmRate)`, append to `deliveries.offers` with 10-minute `expiresAt`, and emit `delivery:offer` via Socket.IO + SMS/push.
9. **Atomic Acceptance:** Driver calls `POST /deliveries/:id/accept`. Server executes `Deliveries.findOneAndUpdate({ _id, status: { $in: ["matching", "offered"] }, assignedDriverId: null }, ...)`, deducts capacity from `driverRoutes`, and generates 6-digit Pickup & Delivery OTPs.
10. **Cancellation & Reassignment:** If driver rejects, offer expires, or driver cancels before pickup, mark offer `rejected`/`expired`, restore capacity if needed, and re-run matching excluding declined drivers.

### 6.3 Pseudocode
```ts
async function matchDeliveryToDrivers(deliveryId: ObjectId): Promise<void> {
  const delivery = await Delivery.findById(deliveryId);
  if (!delivery || !["matching", "offered"].includes(delivery.status)) return;

  const candidateRoutes = await DriverRoute.find({
    status: { $in: ["scheduled", "active"] },
    availableWeightKg: { $gte: delivery.packageWeightKg },
    availableVolumeCm3: { $gte: delivery.packageVolumeCm3 },
    departureTime: { $lte: delivery.requiredBy },
  }).populate({
    path: "driverId",
    match: { verificationStatus: "verified", isAvailable: true, isDeleted: false },
  });

  const scoredCandidates = [];
  for (const route of candidateRoutes) {
    if (!route.driverId) continue;
    if (!isInsideExpandedBBox(route.routeBoundingBox, delivery.pickupLocation, delivery.dropoffLocation, route.maxDetourKm)) {
      continue;
    }

    const baseKm = estimateRoadKm(route.originLocation, route.destinationLocation);
    const withDeliveryKm =
      estimateRoadKm(route.originLocation, delivery.pickupLocation) +
      estimateRoadKm(delivery.pickupLocation, delivery.dropoffLocation) +
      estimateRoadKm(delivery.dropoffLocation, route.destinationLocation);

    const detourKm = Math.max(0, withDeliveryKm - baseKm);
    if (detourKm > route.maxDetourKm) continue;

    const etaAtFactory = estimateFactoryEta(route.departureTime, route.originLocation, delivery.pickupLocation, delivery.dropoffLocation);
    if (etaAtFactory > delivery.requiredBy) continue;

    const score = computeMatchScore(detourKm, route.maxDetourKm, etaAtFactory, delivery.requiredBy, route.driverId.ratingAvg);
    scoredCandidates.push({ route, driver: route.driverId, detourKm, etaAtFactory, score });
  }

  scoredCandidates.sort((a, b) => b.score - a.score);
  const topOffers = scoredCandidates.slice(0, 3);
  if (topOffers.length > 0) {
    await createAndDispatchOffers(delivery, topOffers);
  }
}
```

### 6.4 Worked Example (Hingna MIDC → MIHAN)
- **Delivery:** 4 bearings (`1.4 kg`, `4,840 cm³`), Pickup at Hingna MIDC (`[79.0011, 21.1122]`), Drop-off at MIHAN (`[79.0432, 21.0598]`), `requiredBy`: `18:00`.
- **Driver Route:** Pickup van (`500 kg` capacity), travelling Hingna MIDC (`[78.9950, 21.1050]`) → Butibori MIDC via Wardha Rd (`[79.0020, 20.9300]`), `departureTime`: `10:30`, `maxDetourKm`: `12 km`.
- **Calculation:**
  - $D_{\text{base}}(O \to D) \approx 26.2\text{ km}$
  - $D_{\text{with}}(O \to P \to F \to D) \approx 1.2 + 9.4 + 19.8 = 30.4\text{ km}$
  - $\Delta D = 30.4 - 26.2 = 4.2\text{ km}$ ($\le 12\text{ km}$ limit — **PASS**)
  - $\Delta T \approx (4.2 / 30) \times 60 + 10 \approx 18.4\text{ min}$; $\text{ETA}_F \approx 11:05$ ($\le 18:00$ — **PASS**)
  - **Result:** Driver receives offer with `detourKm: 4.2`, `payoutAmount: ₹150`, and `matchScore: 91.5`.

---

## SECTION 7: Smart Features (MVP vs. Future)

| Feature | MVP Implementation | Future Advanced Implementation |
| :--- | :--- | :--- |
| **1. Smart Part Finder** | Upload nameplate image → Tesseract.js OCR extracts text & regex-matches `partNumber` → user **must manually confirm** before searching/requesting. | Fine-tuned industrial nameplate vision model + barcode/QR scanner. |
| **2. Inventory Freshness** | `lastStockConfirmedAt` timestamp on `supplierListings`; UI badges (`Fresh` <24h, `Aging` 1–7d, `Stale` >7d); daily cron reminder to suppliers. | Automated ERP/POS webhook stock sync. |
| **3. Alternative Part Recommendations** | Exact `alternatePartNumbers` match + supplier `isAlternativePart: true` flag on quotations; **requires Factory Engineer approval**. | Parametric spec-tolerance matching engine. |
| **4. Urgency Management** | 3 tiers (`normal`, `urgent`, `production_stopping`); priority sorting in supplier feed & high-priority Socket.IO/SMS alerts. | Dynamic SLA escalation & automated radius expansion if unquoted in 15m. |
| **5. Supplier Reliability** | Computed `avgResponseMinutes`, `fulfilmentRatePct`, and `avgRating` from verified `orders` & `reviews`. | Predictive lead-time scoring by part category. |
| **6. Delivery Optimisation** | Single-order route corridor matching with detour & capacity checks. | Multi-stop VRP chaining (1 driver carrying 2–3 orders along a corridor). |
| **7. Downtime Analytics** | Track request-to-match time, order fulfilment time, delivery duration, and `reportedDowntimeSavedMinutes` on `orders`. | Cost-of-downtime ROI calculator & predictive spares stocking alerts. |

---

## SECTION 8: Frontend Implementation

### 8.1 Project Structure (`client/src/`)
```text
client/src/
├── api/            # axiosInstance.ts (JWT refresh interceptor), authApi.ts, partsApi.ts, ordersApi.ts, driverApi.ts
├── components/     # ui/ (Button, Badge, Modal, Table, EmptyState, Skeleton), maps/ (RoutePreviewMap), charts/
├── context/        # AuthContext.tsx, SocketContext.tsx, NotificationContext.tsx
├── hooks/          # useAuth.ts, useDebounce.ts, useSocketEvent.ts
├── layouts/        # AuthLayout.tsx, DashboardLayout.tsx (role-based sidebar + topbar)
├── pages/
│   ├── auth/       # Login, Register, VerifyOtp, OnboardingWizard
│   ├── factory/    # Overview, PartSearch, SmartFinder, CreateRequest, RequestDetailQuotes, Orders, OrderTracking
│   ├── supplier/   # Overview, InventoryList, AddEditPart, IncomingRequests, OrdersFulfilment
│   ├── driver/     # Overview, DriverOnboarding, PublishRoute, DeliveryOffers, ActiveDelivery, Earnings
│   └── admin/      # Overview, VerificationQueue, ListingModeration, Disputes, Analytics
├── routes/         # AppRouter.tsx, ProtectedRoute.tsx, RoleRoute.tsx
└── types/          # TypeScript interfaces mirroring Mongoose schemas
```

### 8.2 Industrial SaaS UI/UX Direction
- **Palette:** Slate/Charcoal neutral surfaces (`#F8FAFC` background, `#FFFFFF` cards, `#0F172A` primary text), Industrial Cobalt (`#1D4ED8`) primary actions, Amber (`#D97706`) for `urgent`, Crimson (`#DC2626`) for `production_stopping`, Emerald (`#059669`) for `verified`/`delivered`.
- **Typography:** `Inter` for UI + `JetBrains Mono` for `partNumber`, `orderNumber`, and OTP codes.
- **States:** Every data view implements explicit Skeleton loading states, actionable Error banners with retry, and guided Empty states. No decorative gradients or unnecessary animations.

---

## SECTION 9: Backend Implementation

### 9.1 Project Structure (`server/src/`)
```text
server/src/
├── config/         # env.ts (Zod-validated), db.ts (Mongoose replica-set connection), logger.ts (Winston)
├── controllers/    # Thin HTTP handlers delegating to services
├── integrations/   # mapsAdapter.ts, storageAdapter.ts (Cloudinary), notificationAdapter.ts, ocrAdapter.ts, paymentAdapter.ts
├── jobs/           # staleInventoryJob.ts, expireOffersJob.ts, expireRequestsJob.ts (node-cron)
├── middleware/     # auth.ts (verifyJwt), rbac.ts (requireRole, requireOrgAccess), validate.ts, errorHandler.ts, upload.ts
├── models/         # 14 Mongoose schemas matching DATABASE_SCHEMA.md
├── routes/         # v1/*.routes.ts mounted at /api/v1
├── services/       # Core business logic (orderService.ts, routeMatchingService.ts, etc.)
├── sockets/        # socketServer.ts (JWT handshake + room management)
├── utils/          # AppError.ts, otp.ts, geo.ts, idGenerator.ts
└── validators/     # Zod schemas for request bodies & query params
```

---

## SECTION 10: Security and Privacy

1. **Password & Token Security:** Argon2id hashing (`memoryCost: 65536`, `timeCost: 3`); short-lived Access JWT (15m) in memory + HttpOnly/Secure/SameSite=Strict Refresh Cookie (7d) rotated on use.
2. **RBAC & Organisation Isolation:** Every query on `supplierListings`, `partRequests`, `quotations`, and `orders` scopes to `req.user.organisationId` (unless `role === "admin"`).
3. **Location & Driver Privacy:**
   - Before delivery acceptance, driver offers show only approximate industrial zone/city—never exact factory gate addresses or buyer phone numbers.
   - Driver `currentLocation` is stored/broadcast **only** during `en_route_to_pickup` and `in_transit`, scoped strictly to Socket.IO room `order:<orderId>`.
4. **Input, Upload & Injection Protection:** Zod schema validation, `express-mongo-sanitize` against NoSQL `$` operator injection, strict MIME (`image/jpeg`, `image/png`, `application/pdf`) + 5MB limit on uploads, Helmet headers, strict CORS allowlist.
5. **OTP & Audit Logging:** Pickup/Delivery OTPs are stored as cryptographic hashes (`select: false`); all verifications, suspensions, and dispute resolutions write immutable `auditLogs`.

---

## SECTION 11: Testing Strategy

- **Unit Tests (Jest):** Route-matching scoring & detour math, OTP generation/verification, state-machine transitions, Zod validators.
- **Integration & API Tests (Supertest + MongoDB Memory Replica Set):** Full CRUD, RBAC `401`/`403` checks, transactional stock decrement.
- **Frontend Tests (Vitest + React Testing Library):** Form validation, protected route redirects, quotation comparison rendering.
- **E2E Tests (Playwright):** Complete Factory → Supplier → Driver → OTP Delivery lifecycle.

### Critical Edge Cases & Expected Outcomes

| Edge Case | Expected System Behaviour |
| :--- | :--- |
| **No supplier available** | Search returns empty state; Factory can broadcast `partRequest` with wider `searchRadiusKm` (up to 250 km). |
| **Supplier stock becomes unavailable** | Concurrent `POST /orders` fails atomic `stockQuantity >= qty` check → transaction aborts → `409 INSUFFICIENT_STOCK`. |
| **Multiple drivers accept simultaneously** | Atomic `findOneAndUpdate({ assignedDriverId: null })` succeeds for 1st driver; 2nd receives `409 DELIVERY_ALREADY_ASSIGNED`. |
| **Driver cancels after acceptance** | `POST /deliveries/:id/cancel-assignment` resets status to `matching`, restores `driverRoutes` capacity, and re-runs matcher. |
| **Invalid pickup/delivery OTP** | Returns `400 INVALID_PICKUP_OTP` / `400 INVALID_DELIVERY_OTP`; order state does not advance; attempt logged. |
| **Delivery deadline missed** | Background job flags `deliveries` past `requiredBy`, notifies Factory & Admin, enables dispute/reassignment. |
| **Duplicate order submission** | Same `idempotencyKey` returns `409 DUPLICATE_IDEMPOTENCY_KEY` (or cached order) without double-decrementing stock. |
| **Unauthorised access** | Cross-org or wrong-role request returns `403 FORBIDDEN` and logs attempt. |
| **Payment failure** | `payments.status` set to `failed`; `orders` history preserved; Factory can retry payment without recreating order. |

---

## SECTION 12: Deployment and DevOps

- **Local Development:** Node.js 20 LTS, MongoDB 7 (local replica set or Atlas M0 free tier for transactions), `.env` validated at boot via Zod.
- **Staging & Production:**
  - **Frontend:** Vercel or Netlify (auto-build from `main`, `VITE_API_URL` env).
  - **Backend:** Render, Railway, or AWS EC2/ECS (Node 20, PM2/Docker, health check `/api/v1/health`).
  - **Database:** MongoDB Atlas M10+ (automated daily snapshots + point-in-time recovery).
- **Git & CI/CD:** `main` (production), `develop` (integration), `feature/*` branches. GitHub Actions runs `tsc --noEmit`, ESLint, and Jest/Supertest on every PR.
- **Observability:** Winston structured JSON logs, Sentry for uncaught frontend/backend exceptions, UptimeRobot on `/api/v1/health`.

---

## SECTION 13: Development Roadmap

Development is structured into **10 sequential/parallelizable milestones** (Setup → Auth → Inventory → Search/Requests → Quotations/Orders → Driver/Matching → Tracking/Notifications → Admin → Security/Deploy → Pilot). Full task breakdowns, dependencies, testing gates, and Definitions of Done are in [DEVELOPMENT_ROADMAP.md](file:///c:/Users/Kamal/Desktop/Metro-Hackathon/DEVELOPMENT_ROADMAP.md).

---

## SECTION 14: Project Acceptance Criteria & Unresolved Decisions

### 14.1 Acceptance Criteria
The first working release is complete when all 11 measurable acceptance criteria in [DEVELOPMENT_ROADMAP.md Section 3](file:///c:/Users/Kamal/Desktop/Metro-Hackathon/DEVELOPMENT_ROADMAP.md#L139-L153) pass end-to-end verification, including Factory request creation, Supplier inventory & quoting, transactional order creation, route-based driver matching, atomic delivery acceptance, OTP-verified pickup/delivery, strict RBAC, and failure resilience.

### 14.2 Unresolved Technical Decisions (To Be Finalised Before Milestone 5/6)
1. **Maps Provider Selection:** OpenRouteService (free tier) vs. Google Maps Distance Matrix API (paid, higher accuracy for Indian industrial zones).
2. **SMS Gateway:** MSG91 vs. Twilio for Indian `+91` OTP delivery (DLT registration required in India).
3. **Payment Model for MVP:** Whether MVP launches with Net-30 B2B invoicing / Cash-on-Delivery only, or integrates Razorpay Escrow immediately.
4. **Driver Payout Settlement:** Manual weekly bank settlement via Admin export vs. automated RazorpayX Payouts.
