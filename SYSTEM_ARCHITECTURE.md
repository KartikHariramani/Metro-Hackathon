# SpareRoute — System Architecture (`SYSTEM_ARCHITECTURE.md`)

> **Architecture Pattern:** Modular Monolith on the MERN Stack  
> **Core Stack:** MongoDB + Mongoose, Express.js, React (TypeScript + Vite + Tailwind CSS), Node.js + Socket.IO  
> **Repository State:** Greenfield (`c:\Users\Kamal\Desktop\Metro-Hackathon` has no existing codebase).

---

## 1. Architectural Overview

SpareRoute is designed as a **modular monolith** rather than microservices. A single Node.js/Express backend serves REST APIs (`/api/v1/*`), hosts Socket.IO for real-time events, and runs lightweight in-process scheduled jobs (`node-cron`), backed by a single MongoDB replica-set database (required for multi-document ACID transactions on stock reservation).

### 1.1 Layer Responsibilities
1. **Presentation Layer (React + TypeScript):** Role-specific dashboards (`Factory`, `Supplier`, `Driver`, `Admin`), Axios HTTP client with JWT refresh interceptors, Socket.IO client for live notifications and order/delivery tracking.
2. **API & Real-Time Gateway (Express + Socket.IO):** Request parsing, Helmet security headers, CORS, rate limiting, JWT authentication, RBAC & organisation-isolation middleware, Joi/Zod request validation.
3. **Domain Services Layer:** Pure business logic decoupled from HTTP (`authService`, `inventoryService`, `partRequestService`, `quotationService`, `orderService`, `routeMatchingService`, `deliveryService`, `notificationService`, `ocrService`).
4. **Data Access Layer (Mongoose ODM):** Schema validation, `2dsphere` geospatial queries, atomic conditional updates, and multi-document transactions.
5. **External Integrations (Adapter Pattern):**
   - **Required for MVP:** Geocoding & Distance/Routing API (e.g., OpenRouteService / Google Maps), Object Storage (Cloudinary free tier for part/doc images), Email/SMS OTP (Nodemailer + SMTP / Twilio or MSG91).
   - **Optional / Post-MVP:** Payment Gateway (`PaymentProviderAdapter` for Razorpay/Stripe), Advanced Cloud OCR.

---

## 2. Diagram 1: Overall System Architecture

```mermaid
flowchart TD
    subgraph Clients["Client Applications (React + TypeScript + Tailwind)"]
        F["Factory Dashboard"]
        S["Supplier Dashboard"]
        D["Driver Web App"]
        A["Admin Console"]
    end

    subgraph Backend["Node.js + Express Modular Monolith"]
        GW["API Gateway: Helmet, CORS, Rate Limiter"]
        AUTH["Auth & RBAC Middleware (JWT + Org Isolation)"]
        CTRL["REST Controllers (/api/v1/*)"]
        WS["Socket.IO Server (Rooms: user, org, order)"]
        SVC["Domain Services (Order, Matching, Inventory, OCR)"]
        JOBS["Background Jobs (Stale Stock, Offer Expiry)"]
    end

    subgraph Data["Persistence & External Adapters"]
        DB[("MongoDB Replica Set (2dsphere + ACID Tx)")]
        CLOUD["Cloudinary (Images & Verification Docs)"]
        MAPS["Maps & Geocoding Adapter"]
        MSG["Email / SMS Notification Adapter"]
        PAY["Payment Gateway Adapter (Optional MVP)"]
    end

    F & S & D & A -->|HTTPS REST| GW
    F & S & D -->|WSS Socket.IO| WS
    GW --> AUTH --> CTRL --> SVC
    WS <--> SVC
    JOBS --> SVC
    SVC --> DB
    SVC --> CLOUD
    SVC --> MAPS
    SVC --> MSG
    SVC --> PAY
```

---

## 3. Diagram 2: User Authentication & Onboarding Flow

```mermaid
sequenceDiagram
    actor U as User (Factory / Supplier / Driver)
    participant FE as React Frontend
    participant API as Express Auth Controller
    participant DB as MongoDB (users / orgs / drivers)
    participant MSG as Email/SMS Adapter

    U->>FE: Submit Registration (role, email, phone, password)
    FE->>API: POST /api/v1/auth/register
    API->>API: Hash password (Argon2id) & generate 6-digit OTP
    API->>DB: Insert user (verificationStatus: "unverified")
    API->>MSG: Send Email/SMS OTP
    API-->>FE: 201 Created (Access JWT + HttpOnly Refresh Cookie)

    U->>FE: Enter OTP
    FE->>API: POST /api/v1/auth/verify-otp
    API->>DB: Mark isEmailVerified / isPhoneVerified = true

    U->>FE: Submit Org / Driver Profile + Docs
    FE->>API: POST /api/v1/organisations (or /drivers/profile)
    API->>DB: Insert org/driver (verificationStatus: "pending")
    API-->>FE: 201 Created (Awaiting Admin Verification)

    Note over DB: Admin reviews docs via /api/v1/admin/*/verify
    API->>DB: Update verificationStatus = "verified" + AuditLog
    API->>MSG: Notify User of Approval
```

---

## 4. Diagram 3: Spare-Part Request Workflow

```mermaid
sequenceDiagram
    actor F as Factory Engineer
    participant FE as Factory UI
    participant API as Express API
    participant OCR as Smart Part Finder (OCR)
    participant DB as MongoDB
    participant WS as Socket.IO

    F->>FE: Upload Nameplate Photo (Optional)
    FE->>API: POST /api/v1/parts/smart-identify
    API->>OCR: Extract text & candidate partNumber
    OCR-->>API: Suggested partNumber + matching listings
    API-->>FE: Return suggestions (Requires human confirmation)

    F->>FE: Search nearby inventory
    FE->>API: GET /api/v1/parts/search?q=6205-2RS&lat=21.05&lng=79.04
    API->>DB: $geoNear + Text Search on supplierListings
    DB-->>API: Ranked listings with distanceKm & freshness

    F->>FE: Create Urgent Part Request (if broadcast needed)
    FE->>API: POST /api/v1/part-requests
    API->>DB: Save partRequest (status: "open")
    API->>DB: Find verified suppliers within searchRadiusKm
    API->>WS: Emit "part_request:new" to nearby supplier rooms
    API-->>FE: 201 Created (notifiedSuppliersCount)
```

---

## 5. Diagram 4: Supplier Quotation & Order Workflow

```mermaid
sequenceDiagram
    actor S as Local Supplier
    actor F as Factory Buyer
    participant API as Express API
    participant DB as MongoDB (ACID Transaction)
    participant WS as Socket.IO

    S->>API: POST /api/v1/part-requests/:id/quotations
    API->>DB: Insert quotation (status: "submitted")
    API->>DB: Update partRequest (status: "quoted", quotationCount + 1)
    API->>WS: Emit "quotation:received" to factory org room

    F->>API: GET /api/v1/part-requests/:id/quotations
    API-->>F: Side-by-side quotes + reliabilityMetrics

    F->>API: POST /api/v1/orders (quotationId, idempotencyKey)
    API->>DB: Start MongoDB Transaction
    DB->>DB: Check idempotencyKey & quotation validity
    DB->>DB: Atomic stock decrement (stockQuantity >= qty)
    DB->>DB: Mark quotation "accepted", others "rejected"
    DB->>DB: Mark partRequest "ordered"
    DB->>DB: Create order (status: "confirmed") + payment record
    DB-->>API: Commit Transaction
    API->>WS: Emit "order:created" to supplier org room
    API-->>F: 201 Created (Order details)
```

---

## 6. Diagram 5: Driver Route-Matching Workflow

```mermaid
flowchart TD
    A["Order transitions to ready_for_pickup"] --> B["Create Delivery (status: matching)"]
    B --> C["Query verified, available drivers with active/scheduled routes"]
    C --> D["Filter: departureTime & arrivalWindow compatible with requiredBy"]
    D --> E["Filter: availableWeightKg >= pkgWeight & availableVolumeCm3 >= pkgVol"]
    E --> F["Geospatial & Detour Check: Compute D_base vs D_with_delivery"]
    F --> G{"Detour <= route.maxDetourKm AND ETA <= requiredBy?"}
    G -- No --> H["Exclude Route"]
    G -- Yes --> I["Score Driver (Detour, Time Margin, Rating)"]
    I --> J["Send Top-N Offers (Socket.IO + SMS/Push, 10-min TTL)"]
    J --> K{"Driver Accepts?"}
    K -- Reject / Expire --> L["Promote Next Ranked Driver"]
    K -- Accept --> M["Atomic findOneAndUpdate (assignedDriverId: null)"]
    M -- Conflict --> N["Return 409 DELIVERY_ALREADY_ASSIGNED"]
    M -- Success --> O["Deduct Route Capacity, Generate Pickup & Delivery OTPs"]
```

---

## 7. Diagram 6: Complete Order & Delivery Lifecycle

```mermaid
stateDiagram-v2
    [*] --> confirmed: Quotation Accepted / Direct Order
    confirmed --> preparing: Supplier starts packing
    preparing --> ready_for_pickup: Supplier marks ready (Triggers Route Matching)
    ready_for_pickup --> in_transit: Driver enters Pickup OTP at Supplier
    in_transit --> delivered: Driver enters Delivery OTP at Factory
    delivered --> completed: Factory confirms receipt & downtime saved
    confirmed --> cancelled: Cancelled before pickup
    preparing --> cancelled: Cancelled before pickup
    delivered --> disputed: Factory/Supplier raises dispute
    in_transit --> disputed: Damaged or delayed dispute
    disputed --> completed: Admin resolves dispute
    completed --> [*]
    cancelled --> [*]
```

---

## 8. Real-Time Socket.IO Event Architecture

Socket.IO authenticates connections using the same JWT access token during the handshake (`io.use(verifySocketJwt)`). Users automatically join isolated rooms:
- `user:<userId>` — Personal notifications and driver delivery offers.
- `org:<organisationId>` — Incoming part requests, quotations, and order updates for a factory or supplier team.
- `order:<orderId>` — Authorized participants only (buyer factory, seller supplier, assigned driver) for live GPS updates and status transitions.

| Event Name | Direction | Room | Payload Summary |
| :--- | :--- | :--- | :--- |
| `part_request:new` | Server → Client | `org:<supplierOrgId>` | `{ requestId, partTitle, urgency, distanceKm }` |
| `quotation:received` | Server → Client | `org:<factoryOrgId>` | `{ requestId, quotationId, unitPrice, supplierName }` |
| `delivery:offer` | Server → Client | `user:<driverUserId>` | `{ deliveryId, detourKm, payoutAmount, expiresAt }` |
| `order:status_updated` | Server → Client | `order:<orderId>` | `{ orderId, status, updatedAt }` |
| `delivery:location_updated` | Server → Client | `order:<orderId>` | `{ deliveryId, coordinates: [lng, lat], eta }` |

---

## 9. External Service Integration Matrix

| Capability | MVP Choice | Tier / Cost | Optional? | Abstraction |
| :--- | :--- | :--- | :--- | :--- |
| **Maps & Distance** | OpenRouteService / Google Distance Matrix | Free tier / Pay-as-you-go | **Required** (Haversine fallback if API down) | `MapsProviderAdapter` |
| **Geocoding** | Nominatim (OSM) / Google Geocoding | Free / Pay-as-you-go | **Required** | `MapsProviderAdapter` |
| **Image & Doc Storage** | Cloudinary | Free tier (25GB) | **Required** | `StorageAdapter` |
| **Email / SMS OTP** | Nodemailer (SMTP) + MSG91/Twilio | Free SMTP / Paid SMS | **Required** (Email MVP, SMS optional) | `NotificationAdapter` |
| **OCR (Smart Part Finder)** | Tesseract.js (in-process) | Free (OSS) | **Required for Smart Feature** | `OcrAdapter` |
| **Payment Gateway** | Razorpay / Stripe | Transaction fee | **Optional for MVP** (Invoice/COD supported) | `PaymentProviderAdapter` |
