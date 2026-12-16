# UdyogMitra (उद्योगमित्र) — REST API Specification (`API_DOCUMENTATION.md`)

> **Base URL:** `/api/v1` (Independent `backend/` Express + TypeScript service)  
> **Protocol:** HTTPS (REST JSON) + WSS (Socket.IO for real-time updates)  
> **Authentication:** Supabase Auth JWT Bearer Token (`Authorization: Bearer <accessToken>`) validated via `supabaseAdmin.auth.getUser(token)`

---

## 1. API Conventions & Standards

### 1.1 Versioning
All endpoints are prefixed with `/api/v1`. Breaking changes require incrementing the URI version (`/api/v2`).

### 1.2 Standard Response Envelopes

**Success (Single Resource / Action):**
```json
{
  "success": true,
  "message": "Quotation submitted successfully",
  "data": { }
}
```

**Success (Paginated List):**
```json
{
  "success": true,
  "message": "OK",
  "data": [ ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 84,
    "totalPages": 5
  }
}
```

**Error Response:**
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input parameters",
    "details": [
      { "field": "unitPrice", "message": "unitPrice must be >= 0" }
    ]
  },
  "requestId": "req_9f8e7d6c5b"
}
```

### 1.3 HTTP Status Codes
- `200 OK`: Successful read, update, or action.
- `201 Created`: Resource created.
- `400 Bad Request`: Validation error or malformed JSON.
- `401 Unauthorized`: Missing, expired, or invalid JWT.
- `403 Forbidden`: Authenticated user lacks required role, verification, or organisation ownership.
- `404 Not Found`: Resource does not exist or is soft-deleted.
- `409 Conflict`: Duplicate key, insufficient stock, or delivery already assigned.
- `422 Unprocessable Entity`: Invalid state transition (e.g., accepting an expired quotation).
- `429 Too Many Requests`: Rate limit exceeded.
- `500 Internal Server Error`: Unhandled server error.

### 1.4 Pagination, Sorting & Filtering
List endpoints accept:
- `page` (default `1`, min `1`), `limit` (default `20`, max `100`)
- `sort` (e.g., `createdAt:desc`, `unitPrice:asc`)
- Resource-specific filters (e.g., `status`, `category`, `urgency`).

### 1.5 Rate Limiting
- **Auth endpoints (`/auth/*`):** 10 requests / 15 minutes per IP.
- **General authenticated APIs:** 120 requests / minute per user/IP.
- **Public search (`/parts/search`):** 60 requests / minute per IP.

---

## 2. Module Specifications

---

### Module 1: Authentication (`/api/v1/auth`)

#### `POST /api/v1/auth/register`
- **Description:** Register a new user account (`factory`, `supplier`, or `driver`).
- **Auth:** Public | **Role:** None
- **Body:** `{ "fullName": "string", "email": "string", "phone": "+91...", "password": "string", "role": "factory|supplier|driver" }`
- **Validation:** `password` min 8 chars (1 upper, 1 lower, 1 digit); `role` cannot be `admin`.
- **201 Success:** `{ "user": { "id", "fullName", "email", "role", "verificationStatus" }, "accessToken": "..." }`
- **Errors:** `400 VALIDATION_ERROR`, `409 EMAIL_OR_PHONE_EXISTS`

#### `POST /api/v1/auth/login`
- **Description:** Authenticate with email/phone and password; issues short-lived Access JWT (15m) and HTTP-only Refresh Cookie (7d).
- **Auth:** Public | **Role:** None
- **Body:** `{ "identifier": "email_or_phone", "password": "string" }`
- **200 Success:** `{ "user": {...}, "accessToken": "..." }`
- **Errors:** `401 INVALID_CREDENTIALS`, `403 ACCOUNT_SUSPENDED`

#### `POST /api/v1/auth/refresh`
- **Description:** Rotate refresh token and issue a new access token.
- **Auth:** Refresh Cookie | **Role:** Any
- **200 Success:** `{ "accessToken": "..." }`
- **Errors:** `401 INVALID_REFRESH_TOKEN`

#### `POST /api/v1/auth/logout`
- **Description:** Invalidate refresh token hash in DB and clear cookie.
- **Auth:** Required | **Role:** Any
- **200 Success:** `{ "loggedOut": true }`

#### `POST /api/v1/auth/verify-otp`
- **Description:** Verify email or phone OTP during onboarding.
- **Auth:** Required | **Role:** Any
- **Body:** `{ "channel": "email|phone", "otp": "123456" }`
- **200 Success:** `{ "isEmailVerified": true, "isPhoneVerified": true }`
- **Errors:** `400 INVALID_OR_EXPIRED_OTP`

#### `POST /api/v1/auth/forgot-password` & `POST /api/v1/auth/reset-password`
- **Description:** Request password reset token via email/SMS and reset password using token.
- **Auth:** Public | **Role:** None
- **Body (`reset-password`):** `{ "token": "string", "newPassword": "string" }`
- **200 Success:** `{ "passwordReset": true }`

---

### Module 2: Users (`/api/v1/users`)

#### `GET /api/v1/users/me`
- **Description:** Get current authenticated user profile and linked organisation/driver summary.
- **Auth:** Required | **Role:** Any
- **200 Success:** `{ "user": {...}, "organisation": {...}, "driver": {...} }`

#### `PATCH /api/v1/users/me`
- **Description:** Update own name or notification preferences (cannot change `role` or `verificationStatus`).
- **Auth:** Required | **Role:** Any
- **Body:** `{ "fullName": "string" }`
- **200 Success:** `{ "user": {...} }`

---

### Module 3: Organisations (`/api/v1/organisations`)

#### `POST /api/v1/organisations`
- **Description:** Create and link a Factory or Supplier organisation during onboarding.
- **Auth:** Required | **Role:** `factory`, `supplier`
- **Body:** `{ "name", "type": "factory|supplier", "gstNumber", "businessRegNumber", "industrySector", "contactEmail", "contactPhone", "address": { "line1", "city", "industrialZone", "state", "postalCode", "country" }, "coordinates": [lng, lat], "verificationDocs": [{ "docType", "fileUrl" }] }`
- **Validation:** `type` must match `user.role`; `coordinates` valid `[lng, lat]`.
- **201 Success:** `{ "organisation": {...} }`
- **Errors:** `409 ORGANISATION_ALREADY_LINKED`, `400 VALIDATION_ERROR`

#### `GET /api/v1/organisations/me` & `PATCH /api/v1/organisations/me`
- **Description:** View or update own organisation details (updating GST/docs resets `verificationStatus` to `pending`).
- **Auth:** Required | **Role:** `factory`, `supplier` (`orgRole: owner|manager` for PATCH)
- **200 Success:** `{ "organisation": {...} }`

---

### Module 4: Supplier Inventory (`/api/v1/supplier/listings`)

#### `POST /api/v1/supplier/listings`
- **Description:** Publish a new spare-part listing.
- **Auth:** Required (Verified Supplier) | **Role:** `supplier`
- **Body:** `{ "title", "partNumber", "alternatePartNumbers": [], "brand", "category", "condition", "description", "specifications": {}, "images": [], "unitPrice", "stockQuantity", "minOrderQuantity", "packageWeightKg", "packageDimensionsCm": { "length", "width", "height" } }`
- **201 Success:** `{ "listing": {...} }`
- **Errors:** `403 SUPPLIER_NOT_VERIFIED`, `400 VALIDATION_ERROR`

#### `GET /api/v1/supplier/listings`
- **Description:** List own supplier inventory with filters (`category`, `isActive`, `staleOnly`).
- **Auth:** Required | **Role:** `supplier`
- **200 Success:** Paginated array of listings.

#### `PATCH /api/v1/supplier/listings/:id`
- **Description:** Update price, stock quantity, specs, or active toggle; refreshes `lastStockConfirmedAt` when `stockQuantity` is updated.
- **Auth:** Required | **Role:** `supplier` (owner org only)
- **200 Success:** `{ "listing": {...} }`
- **Errors:** `403 FORBIDDEN_ORG_ACCESS`, `404 NOT_FOUND`

#### `POST /api/v1/supplier/listings/:id/confirm-stock`
- **Description:** One-click inventory freshness confirmation without editing other fields.
- **Auth:** Required | **Role:** `supplier`
- **200 Success:** `{ "lastStockConfirmedAt": "..." }`

#### `DELETE /api/v1/supplier/listings/:id`
- **Description:** Soft-delete a listing (`isDeleted: true`).
- **Auth:** Required | **Role:** `supplier`
- **200 Success:** `{ "deleted": true }`

---

### Module 5: Part Search (`/api/v1/parts`)

#### `GET /api/v1/parts/search`
- **Description:** Geospatial + full-text spare-part search across verified suppliers.
- **Auth:** Required | **Role:** `factory`, `admin`
- **Query Params:** `q` (keyword/partNumber), `category`, `lat`, `lng`, `radiusKm` (default `50`), `inStockOnly` (default `true`), `maxPrice`, `sort` (`distance|price|freshness`), `page`, `limit`.
- **200 Success:** Paginated listings enriched with `distanceKm`, `supplierReliability`, and `freshnessStatus` (`fresh|aging|stale`).

#### `POST /api/v1/parts/smart-identify`
- **Description:** Upload a component/nameplate image; runs OCR extraction (MVP: Tesseract.js / cloud OCR adapter) to suggest `partNumber`, `brand`, and matching listings. Requires human confirmation before creating a request.
- **Auth:** Required | **Role:** `factory`
- **Body (`multipart/form-data`):** `image` (JPEG/PNG, max 5MB)
- **200 Success:** `{ "extractedText": "...", "suggestedPartNumber": "6205-2RS", "suggestedBrand": "SKF", "confidenceNote": "Verify extracted part number before ordering", "matchingListings": [...] }`

---

### Module 6: Part Requests (`/api/v1/part-requests`)

#### `POST /api/v1/part-requests`
- **Description:** Create an urgent or normal spare-part request and notify nearby verified suppliers within `searchRadiusKm`.
- **Auth:** Required (Verified Factory) | **Role:** `factory`
- **Body:** `{ "partTitle", "partNumber", "brandPreference", "allowEquivalent": true, "category", "quantity", "urgency": "normal|urgent|production_stopping", "requiredBy": "ISO8601", "maxBudgetPerUnit", "description", "images": [], "searchRadiusKm": 50 }`
- **201 Success:** `{ "partRequest": {...}, "notifiedSuppliersCount": 6 }`

#### `GET /api/v1/part-requests`
- **Description:** Factory views its own requests; Suppliers view open requests within their service radius matching their categories.
- **Auth:** Required | **Role:** `factory`, `supplier`, `admin`
- **Query Params:** `status`, `urgency`, `category`, `page`, `limit`
- **200 Success:** Paginated list of `partRequests`.

#### `GET /api/v1/part-requests/:id`
- **Description:** Get request details (and quotations if Factory/Admin).
- **Auth:** Required | **Role:** `factory`, `supplier`, `admin`
- **200 Success:** `{ "partRequest": {...} }`

#### `PATCH /api/v1/part-requests/:id/cancel`
- **Description:** Cancel an `open` or `quoted` part request before an order is placed.
- **Auth:** Required | **Role:** `factory` (owner org)
- **200 Success:** `{ "partRequest": { "status": "cancelled" } }`
- **Errors:** `422 CANNOT_CANCEL_ORDERED_REQUEST`

---

### Module 7: Quotations (`/api/v1/quotations`)

#### `POST /api/v1/part-requests/:requestId/quotations`
- **Description:** Supplier submits a quotation for an open part request.
- **Auth:** Required (Verified Supplier) | **Role:** `supplier`
- **Body:** `{ "supplierListingId", "offeredPartTitle", "offeredPartNumber", "offeredBrand", "isAlternativePart": false, "unitPrice", "quantityAvailable", "estimatedPrepMinutes", "estimatedPackageWeightKg", "estimatedDimensionsCm": { "length", "width", "height" }, "notes", "validUntil" }`
- **201 Success:** `{ "quotation": {...} }`
- **Errors:** `409 DUPLICATE_QUOTATION`, `422 REQUEST_NOT_OPEN`

#### `GET /api/v1/part-requests/:requestId/quotations`
- **Description:** Factory compares all quotations for a part request, enriched with supplier reliability metrics and estimated delivery fee.
- **Auth:** Required | **Role:** `factory` (owner org), `admin`
- **200 Success:** `{ "quotations": [...] }`

#### `PATCH /api/v1/quotations/:id/withdraw`
- **Description:** Supplier withdraws a `submitted` quotation before acceptance.
- **Auth:** Required | **Role:** `supplier` (owner org)
- **200 Success:** `{ "quotation": { "status": "withdrawn" } }`

---

### Module 8: Orders (`/api/v1/orders`)

#### `POST /api/v1/orders`
- **Description:** Factory accepts a quotation (or places a direct catalog order) to create an order. Executes inside a MongoDB transaction: atomically decrements `supplierListings.stockQuantity` (if linked), marks quotation `accepted`, rejects competing quotations, and creates `orders` + `payments` records.
- **Auth:** Required (Verified Factory) | **Role:** `factory`
- **Body:** `{ "quotationId": "ObjectId", "idempotencyKey": "UUID" }` (or `{ "supplierListingId", "quantity", "requiredBy", "urgency", "idempotencyKey" }`)
- **201 Success:** `{ "order": {...} }`
- **Errors:** `409 INSUFFICIENT_STOCK`, `409 DUPLICATE_IDEMPOTENCY_KEY`, `422 QUOTATION_EXPIRED`

#### `GET /api/v1/orders`
- **Description:** List orders scoped to the caller's organisation (`factoryOrgId` or `supplierOrgId`), or all orders for `admin`.
- **Auth:** Required | **Role:** `factory`, `supplier`, `admin`
- **Query Params:** `status`, `urgency`, `page`, `limit`
- **200 Success:** Paginated `orders`.

#### `GET /api/v1/orders/:id`
- **Description:** Get full order details, timeline (`statusHistory`), and linked delivery summary (hiding driver phone/exact live coordinates until `assigned`).
- **Auth:** Required | **Role:** `factory` (owner), `supplier` (owner), `admin`
- **200 Success:** `{ "order": {...}, "delivery": {...} }`

#### `PATCH /api/v1/orders/:id/status`
- **Description:** Supplier transitions order (`confirmed` → `preparing` → `ready_for_pickup`). Transitioning to `ready_for_pickup` triggers the Route Matching Engine to create a `deliveries` record and send offers to eligible drivers.
- **Auth:** Required | **Role:** `supplier` (owner), `factory` (for `completed` / `cancelled`), `admin`
- **Body:** `{ "status": "preparing|ready_for_pickup|completed|cancelled", "reason": "string", "reportedDowntimeSavedMinutes": 120 }`
- **200 Success:** `{ "order": {...} }`
- **Errors:** `422 INVALID_STATE_TRANSITION`

---

### Module 9: Drivers (`/api/v1/drivers`)

#### `POST /api/v1/drivers/profile`
- **Description:** Submit driver onboarding details, vehicle specs, capacity, and verification documents.
- **Auth:** Required | **Role:** `driver`
- **Body:** `{ "vehicleType", "vehicleRegistrationNo", "licenseNumber", "licenseExpiry", "maxWeightKg", "maxVolumeCm3", "verificationDocs": [{ "docType", "fileUrl" }] }`
- **201 Success:** `{ "driver": {...} }`

#### `GET /api/v1/drivers/me` & `PATCH /api/v1/drivers/me/availability`
- **Description:** Get driver profile & earnings summary, or toggle `isAvailable`.
- **Auth:** Required | **Role:** `driver`
- **200 Success:** `{ "driver": {...} }`

---

### Module 10: Route Management (`/api/v1/driver-routes`)

#### `POST /api/v1/driver-routes`
- **Description:** Verified driver publishes an intended travel route. Automatically triggers matching against any pending `deliveries` in `matching` state.
- **Auth:** Required (Verified Driver) | **Role:** `driver`
- **Body:** `{ "originAddress", "originCoordinates": [lng, lat], "destinationAddress", "destinationCoordinates": [lng, lat], "departureTime", "estimatedArrivalTime", "maxDetourKm", "availableWeightKg", "availableVolumeCm3" }`
- **201 Success:** `{ "route": {...} }`
- **Errors:** `403 DRIVER_NOT_VERIFIED`, `400 INVALID_CAPACITY_OR_TIME`

#### `GET /api/v1/driver-routes` & `PATCH /api/v1/driver-routes/:id/cancel`
- **Description:** List driver's own routes or cancel a `scheduled` route.
- **Auth:** Required | **Role:** `driver`
- **200 Success:** `{ "routes": [...] }`

---

### Module 11: Delivery Matching (`/api/v1/deliveries`)

#### `GET /api/v1/deliveries/offers`
- **Description:** Driver views active delivery offers matched to their published routes, showing detour distance, additional time, payout, and general pickup/dropoff zones (exact factory/supplier street addresses are revealed only after acceptance).
- **Auth:** Required (Verified Driver) | **Role:** `driver`
- **200 Success:** `{ "offers": [...] }`

#### `POST /api/v1/deliveries/:id/accept`
- **Description:** Driver atomically accepts a delivery offer. Uses `findOneAndUpdate` guard to prevent duplicate assignment; deducts package weight/volume from `driverRoutes.availableWeightKg`; generates 6-digit Pickup OTP (for supplier) and Delivery OTP (for factory).
- **Auth:** Required (Verified Driver) | **Role:** `driver`
- **Body:** `{ "driverRouteId": "ObjectId" }`
- **200 Success:** `{ "delivery": {...} }`
- **Errors:** `409 DELIVERY_ALREADY_ASSIGNED`, `422 OFFER_EXPIRED`

#### `POST /api/v1/deliveries/:id/reject`
- **Description:** Driver declines an offer so the engine can promote the next ranked driver.
- **Auth:** Required | **Role:** `driver`
- **200 Success:** `{ "rejected": true }`

---

### Module 12: Delivery Tracking (`/api/v1/deliveries`)

#### `POST /api/v1/deliveries/:id/confirm-pickup`
- **Description:** Driver confirms pickup at supplier using the 6-digit Pickup OTP provided by the supplier. Transitions delivery to `picked_up` / `in_transit` and order to `in_transit`.
- **Auth:** Required | **Role:** `driver` (assigned driver only)
- **Body:** `{ "otp": "482910" }`
- **200 Success:** `{ "delivery": { "status": "in_transit", "pickedUpAt": "..." } }`
- **Errors:** `400 INVALID_PICKUP_OTP`

#### `POST /api/v1/deliveries/:id/confirm-delivery`
- **Description:** Driver confirms drop-off at factory using the 6-digit Delivery OTP provided by the factory + optional proof-of-delivery photo. Transitions delivery & order to `delivered`, credits driver earnings.
- **Auth:** Required | **Role:** `driver` (assigned driver only)
- **Body:** `{ "otp": "910234", "proofOfDeliveryUrl": "https://..." }`
- **200 Success:** `{ "delivery": { "status": "delivered", "deliveredAt": "..." } }`
- **Errors:** `400 INVALID_DELIVERY_OTP`

#### `POST /api/v1/deliveries/:id/location`
- **Description:** Driver app pushes periodic GPS coordinates during active `en_route_to_pickup` or `in_transit` states; broadcast via Socket.IO room `order:<orderId>` to authorized factory/supplier users only.
- **Auth:** Required | **Role:** `driver` (assigned driver only)
- **Body:** `{ "coordinates": [lng, lat] }`
- **200 Success:** `{ "updated": true }`

#### `POST /api/v1/deliveries/:id/cancel-assignment`
- **Description:** Driver cancels after acceptance (with reason); resets delivery to `matching`, restores route capacity, and re-runs the Route Matching Engine.
- **Auth:** Required | **Role:** `driver` (assigned driver only, before `picked_up`)
- **Body:** `{ "reason": "Vehicle breakdown" }`
- **200 Success:** `{ "requeued": true }`

---

### Module 13: Payments (`/api/v1/payments`)

> **Integration Note:** Payment gateway specifics (e.g., Razorpay/Stripe SDKs, webhook signatures) are intentionally abstracted behind a `PaymentProviderAdapter`. Do not hardcode provider-specific payloads until a gateway is selected.

#### `POST /api/v1/payments/orders/:orderId/initiate`
- **Description:** Create a payment intent/order with the configured payment gateway (or record Net-30 invoice authorization for approved B2B factories).
- **Auth:** Required | **Role:** `factory`
- **Body:** `{ "paymentMethod": "gateway|invoice_net30" }`
- **200 Success:** `{ "paymentId": "...", "providerOrderId": "...", "amount": 2206.6, "currency": "INR" }`

#### `POST /api/v1/payments/webhook`
- **Description:** Provider-agnostic webhook endpoint to verify signature and transition payment `authorized` → `captured` or `failed`.
- **Auth:** Provider Signature Header | **Role:** System
- **200 Success:** `{ "received": true }`

---

### Module 14: Notifications (`/api/v1/notifications`)

#### `GET /api/v1/notifications`
- **Description:** Fetch paginated in-app notifications for the current user.
- **Auth:** Required | **Role:** Any
- **Query Params:** `unreadOnly` (`true|false`), `page`, `limit`
- **200 Success:** Paginated notifications + `unreadCount`.

#### `PATCH /api/v1/notifications/:id/read` & `PATCH /api/v1/notifications/read-all`
- **Description:** Mark one or all notifications as read.
- **Auth:** Required | **Role:** Any
- **200 Success:** `{ "updated": true }`

---

### Module 15: Administration (`/api/v1/admin`)

#### `GET /api/v1/admin/verifications/pending`
- **Description:** List pending `organisations` (suppliers/factories) and `drivers` awaiting verification.
- **Auth:** Required | **Role:** `admin`
- **200 Success:** `{ "organisations": [...], "drivers": [...] }`

#### `PATCH /api/v1/admin/organisations/:id/verify` & `PATCH /api/v1/admin/drivers/:id/verify`
- **Description:** Approve or reject an organisation or driver; writes an `auditLogs` entry and sends notification.
- **Auth:** Required | **Role:** `admin`
- **Body:** `{ "decision": "verified|rejected|suspended", "reason": "string" }`
- **200 Success:** `{ "verificationStatus": "verified" }`

#### `PATCH /api/v1/admin/listings/:id/moderate`
- **Description:** Flag or remove non-compliant supplier inventory listings.
- **Auth:** Required | **Role:** `admin`
- **Body:** `{ "moderationStatus": "approved|flagged|removed", "reason": "string" }`
- **200 Success:** `{ "listing": {...} }`

#### `GET /api/v1/admin/disputes` & `PATCH /api/v1/admin/disputes/:id/resolve`
- **Description:** List and resolve order/delivery disputes.
- **Auth:** Required | **Role:** `admin`
- **Body (`resolve`):** `{ "status": "resolved|closed", "resolutionNotes": "string" }`
- **200 Success:** `{ "dispute": {...} }`

#### `GET /api/v1/admin/analytics/overview`
- **Description:** Platform KPIs: active requests, average request-to-match time, order fulfilment rate, active driver routes, and total reported downtime avoided.
- **Auth:** Required | **Role:** `admin`
- **200 Success:** `{ "kpis": {...} }`
