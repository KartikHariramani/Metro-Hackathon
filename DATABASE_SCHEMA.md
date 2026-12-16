# SpareRoute — Database Schema Documentation (`DATABASE_SCHEMA.md`)

> **Database Engine:** MongoDB 7.x with Mongoose 8.x ODM  
> **Architecture:** Modular Monolith (Single Primary Database)  
> **Repository State:** Greenfield (`c:\Users\Kamal\Desktop\Metro-Hackathon` contained no existing code at the time of documentation).

---

## 1. Database Architecture & Design Principles

SpareRoute uses MongoDB as its primary operational datastore, accessed exclusively through Mongoose ODM schemas with strict validation (`runValidators: true`), schema-level middleware, and explicit `ObjectId` references.

### 1.1 Key Design Decisions

1. **ObjectId References vs. Embedding:**
   - **Reference (`ObjectId`)** is used for independent, high-cardinality, or cross-stakeholder entities (`users`, `organisations`, `supplierListings`, `partRequests`, `quotations`, `orders`, `drivers`, `driverRoutes`, `deliveries`, `payments`, `reviews`, `disputes`, `notifications`, `auditLogs`).
   - **Embedding** is used only for tightly coupled, bounded value objects that are never queried independently: `address` + `location` (GeoJSON Point), `dimensions`, `priceBreakdown`, `statusHistory` (bounded to lifecycle transitions), and `offerHistory` on `deliveries`.
   - **Snapshot Fields:** When an order is created from a quotation, key commercial terms (`unitPrice`, `quantity`, `partTitle`, `partNumber`, `pickupAddress`, `deliveryAddress`) are snapshotted onto `orders` so that subsequent edits to `supplierListings` or `organisations` never corrupt historical order records.

2. **Geospatial Indexing (`2dsphere`):**
   - MongoDB GeoJSON `Point` (`{ type: "Point", coordinates: [longitude, latitude] }`) is stored on `organisations.location`, `supplierListings.location` (denormalized from supplier organisation for single-query search), `partRequests.deliveryLocation`, and `driverRoutes.origin` / `driverRoutes.destination` / `driverRoutes.corridorPoints`.
   - **Coordinate Order:** Always `[longitude, latitude]` (WGS84 / EPSG:4326) as required by MongoDB `2dsphere` indexes.

3. **Compound Indexes:**
   - Designed around the hottest query patterns:
     - Spare-part search: `{ status: 1, category: 1, location: "2dsphere" }` and text index on `{ title: "text", partNumber: "text", brand: "text", tags: "text" }`.
     - Incoming requests for suppliers: `{ status: 1, urgency: -1, createdAt: -1 }`.
     - Driver route matching: `{ status: 1, departureTime: 1, availableWeightKg: 1 }`.

4. **Data Consistency & Stock Update Concurrency:**
   - **Optimistic / Atomic Stock Reservation:** Decrementing `supplierListings.stockQuantity` uses an atomic `findOneAndUpdate` with a filter guard `{ _id: listingId, stockQuantity: { $gte: requestedQty }, isDeleted: false }` inside a MongoDB multi-document transaction (`mongoose.startSession()`). If the guarded update returns `null`, the transaction aborts and returns `409 Conflict` (`INSUFFICIENT_STOCK`).
   - **Atomic Delivery Assignment:** Preventing two drivers from accepting the same delivery simultaneously uses an atomic conditional update: `Deliveries.findOneAndUpdate({ _id: deliveryId, status: { $in: ["matching", "offered"] }, assignedDriverId: null }, { $set: { status: "assigned", assignedDriverId: driverId, assignedAt: new Date() } }, { new: true })`.

5. **Soft Deletion:**
   - Core business entities (`users`, `organisations`, `supplierListings`, `drivers`) use `isDeleted: Boolean` (default `false`) and `deletedAt: Date | null` rather than hard `deleteOne()`, preserving referential integrity for historical `orders`, `payments`, `reviews`, and `auditLogs`.
   - Mongoose query middleware (`pre(/^find/)`) filters `{ isDeleted: { $ne: true } }` by default unless `{ includeDeleted: true }` is explicitly passed for admin/audit queries.

6. **Data Retention:**
   - `orders`, `payments`, `disputes`, `auditLogs`: Retained indefinitely (minimum 7 years for industrial/tax compliance).
   - `notifications`: TTL index on `expiresAt` (auto-purged after 90 days if read).
   - `driverRoutes`: Archived/marked `completed` or `expired` after `arrivalWindowEnd`; retained 1 year for route analytics.

---

## 2. Collection Specifications

---

### 2.1 `users`

**Purpose:** Stores authentication credentials, identity, role, verification state, and organisation membership for all platform users (Factory staff, Supplier staff, Drivers, Platform Admins).

| Field | Type | Required | Default | Validation / Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto | Primary key |
| `fullName` | `String` | Yes | — | Trimmed, 2–100 chars |
| `email` | `String` | Yes | — | Lowercase, trimmed, RFC-5322 regex, unique |
| `phone` | `String` | Yes | — | E.164 format (e.g. `+919876543210`), unique |
| `passwordHash` | `String` | Yes | — | Argon2id / bcrypt hash (`select: false`) |
| `role` | `String` | Yes | — | Enum: `factory`, `supplier`, `driver`, `admin` |
| `organisationId` | `ObjectId` | No | `null` | Ref `organisations`; required for `factory` & `supplier` after onboarding |
| `orgRole` | `String` | No | `null` | Enum: `owner`, `manager`, `operator`, `null` |
| `verificationStatus` | `String` | Yes | `unverified` | Enum: `unverified`, `pending`, `verified`, `rejected`, `suspended` |
| `isEmailVerified` | `Boolean` | Yes | `false` | — |
| `isPhoneVerified` | `Boolean` | Yes | `false` | — |
| `refreshTokenHash` | `String` | No | `null` | Hashed active refresh token (`select: false`) |
| `passwordResetTokenHash` | `String` | No | `null` | Hashed reset token (`select: false`) |
| `passwordResetExpiresAt` | `Date` | No | `null` | — |
| `lastLoginAt` | `Date` | No | `null` | — |
| `isDeleted` | `Boolean` | Yes | `false` | Soft delete flag |
| `deletedAt` | `Date` | No | `null` | — |
| `createdAt` | `Date` | Yes | Auto | Mongoose timestamp |
| `updatedAt` | `Date` | Yes | Auto | Mongoose timestamp |

**Relationships:** `organisationId` → `organisations._id`.  
**Indexes:**
- `{ email: 1 }` (unique, partialFilterExpression: `{ isDeleted: false }`)
- `{ phone: 1 }` (unique, partialFilterExpression: `{ isDeleted: false }`)
- `{ organisationId: 1, role: 1 }`
- `{ role: 1, verificationStatus: 1 }`

**Example Document:**
```json
{
  "_id": "6760a1b2c3d4e5f6a7b8c901",
  "fullName": "Rajesh Deshmukh",
  "email": "rajesh.deshmukh@vidarbhasteel.in",
  "phone": "+919823011223",
  "passwordHash": "$argon2id$v=19$m=65536,t=3,p=4$...",
  "role": "factory",
  "organisationId": "6760a1b2c3d4e5f6a7b8c910",
  "orgRole": "manager",
  "verificationStatus": "verified",
  "isEmailVerified": true,
  "isPhoneVerified": true,
  "lastLoginAt": "2026-12-16T09:15:00.000Z",
  "isDeleted": false,
  "deletedAt": null,
  "createdAt": "2026-11-01T08:00:00.000Z",
  "updatedAt": "2026-12-16T09:15:00.000Z"
}
```

---

### 2.2 `organisations`

**Purpose:** Represents industrial factories and local spare-part suppliers, including business verification details, GST/registration numbers, and geospatial coordinates.

| Field | Type | Required | Default | Validation / Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto | Primary key |
| `name` | `String` | Yes | — | Trimmed, 2–150 chars |
| `type` | `String` | Yes | — | Enum: `factory`, `supplier` |
| `gstNumber` | `String` | No | `null` | 15-char alphanumeric GSTIN regex (when provided) |
| `businessRegNumber` | `String` | No | `null` | Udyam / CIN / Shop Act ID |
| `industrySector` | `String` | No | `null` | e.g., `Automotive`, `Textile`, `Steel`, `Bearings & Power Transmission` |
| `contactEmail` | `String` | Yes | — | Valid email |
| `contactPhone` | `String` | Yes | — | E.164 format |
| `address` | `Object` | Yes | — | `{ line1, line2, city, industrialZone, state, postalCode, country }` |
| `location` | `GeoJSON Point` | Yes | — | `{ type: "Point", coordinates: [lng, lat] }` |
| `verificationStatus` | `String` | Yes | `pending` | Enum: `pending`, `verified`, `rejected`, `suspended` |
| `verificationDocs` | `Array<Object>` | No | `[]` | `[{ docType, fileUrl, uploadedAt }]` |
| `verifiedBy` | `ObjectId` | No | `null` | Ref `users` (admin) |
| `verifiedAt` | `Date` | No | `null` | — |
| `rejectionReason` | `String` | No | `null` | Max 500 chars |
| `reliabilityMetrics` | `Object` | Yes | `{...}` | `{ avgRating, reviewCount, avgResponseMinutes, fulfilmentRatePct }` |
| `isDeleted` | `Boolean` | Yes | `false` | Soft delete flag |
| `deletedAt` | `Date` | No | `null` | — |
| `createdAt` | `Date` | Yes | Auto | — |
| `updatedAt` | `Date` | Yes | Auto | — |

**Relationships:** Referenced by `users.organisationId`, `supplierListings.supplierOrgId`, `partRequests.factoryOrgId`, `orders`.  
**Indexes:**
- `{ location: "2dsphere" }`
- `{ type: 1, verificationStatus: 1 }`
- `{ gstNumber: 1 }` (sparse)

**Example Document:**
```json
{
  "_id": "6760a1b2c3d4e5f6a7b8c910",
  "name": "Vidarbha Precision Steel Works",
  "type": "factory",
  "gstNumber": "27AABCV1234F1Z5",
  "businessRegNumber": "UDYAM-MH-20-0012345",
  "industrySector": "Steel & Rolling Mills",
  "contactEmail": "maintenance@vidarbhasteel.in",
  "contactPhone": "+917122554433",
  "address": {
    "line1": "Plot C-14, MIHAN SEZ",
    "line2": "Wardha Road",
    "city": "Nagpur",
    "industrialZone": "MIHAN",
    "state": "Maharashtra",
    "postalCode": "441108",
    "country": "IN"
  },
  "location": {
    "type": "Point",
    "coordinates": [79.0432, 21.0598]
  },
  "verificationStatus": "verified",
  "verificationDocs": [
    {
      "docType": "GST_CERTIFICATE",
      "fileUrl": "https://res.cloudinary.com/spareroute/raw/upload/v1/docs/gst_vidarbha.pdf",
      "uploadedAt": "2026-11-01T08:10:00.000Z"
    }
  ],
  "verifiedBy": "6760a1b2c3d4e5f6a7b8c999",
  "verifiedAt": "2026-11-01T10:00:00.000Z",
  "reliabilityMetrics": {
    "avgRating": 4.8,
    "reviewCount": 12,
    "avgResponseMinutes": 18,
    "fulfilmentRatePct": 98.5
  },
  "isDeleted": false,
  "deletedAt": null,
  "createdAt": "2026-11-01T08:05:00.000Z",
  "updatedAt": "2026-12-10T14:20:00.000Z"
}
```

---

### 2.3 `supplierListings`

**Purpose:** Stores spare-part inventory published by verified local suppliers, including technical specifications, pricing, stock availability, package dimensions/weight (for driver capacity matching), and inventory freshness timestamps.

| Field | Type | Required | Default | Validation / Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto | Primary key |
| `supplierOrgId` | `ObjectId` | Yes | — | Ref `organisations` |
| `createdBy` | `ObjectId` | Yes | — | Ref `users` |
| `title` | `String` | Yes | — | 3–180 chars (e.g., `SKF 6205-2RS Deep Groove Ball Bearing`) |
| `partNumber` | `String` | Yes | — | Uppercase trimmed, 2–64 chars (e.g., `6205-2RS`) |
| `alternatePartNumbers` | `Array<String>` | No | `[]` | Cross-reference OEM/equivalent part numbers |
| `brand` | `String` | Yes | — | 2–80 chars |
| `category` | `String` | Yes | — | Enum: `bearings`, `belts_chains`, `motors`, `valves`, `sensors`, `pumps`, `hydraulics`, `pneumatics`, `electrical`, `fasteners`, `other` |
| `condition` | `String` | Yes | `new` | Enum: `new`, `refurbished`, `surplus_oem` |
| `description` | `String` | No | `""` | Max 2000 chars |
| `specifications` | `Map<String, String>` | No | `{}` | Key-value specs (e.g., `boreDiameter: "25mm"`, `outerDiameter: "52mm"`) |
| `images` | `Array<String>` | No | `[]` | Max 5 Cloudinary URLs |
| `unitPrice` | `Number` | Yes | — | `>= 0` (INR) |
| `currency` | `String` | Yes | `INR` | ISO-4217 |
| `stockQuantity` | `Number` | Yes | `0` | Integer `>= 0` |
| `minOrderQuantity` | `Number` | Yes | `1` | Integer `>= 1` |
| `packageWeightKg` | `Number` | Yes | — | `> 0`, max `5000` |
| `packageDimensionsCm` | `Object` | Yes | — | `{ length: Number, width: Number, height: Number }` |
| `location` | `GeoJSON Point` | Yes | — | Denormalized from `organisations.location` |
| `lastStockConfirmedAt` | `Date` | Yes | `Date.now` | Used for Inventory Freshness indicator |
| `isActive` | `Boolean` | Yes | `true` | Supplier toggle |
| `moderationStatus` | `String` | Yes | `approved` | Enum: `approved`, `flagged`, `removed` |
| `isDeleted` | `Boolean` | Yes | `false` | Soft delete |
| `createdAt` | `Date` | Yes | Auto | — |
| `updatedAt` | `Date` | Yes | Auto | — |

**Indexes:**
- `{ location: "2dsphere" }`
- `{ title: "text", partNumber: "text", alternatePartNumbers: "text", brand: "text" }` (Text index)
- `{ supplierOrgId: 1, isActive: 1, isDeleted: 1 }`
- `{ category: 1, isActive: 1, stockQuantity: 1 }`
- `{ partNumber: 1, brand: 1 }`

**Example Document:**
```json
{
  "_id": "6760a1b2c3d4e5f6a7b8c920",
  "supplierOrgId": "6760a1b2c3d4e5f6a7b8c915",
  "createdBy": "6760a1b2c3d4e5f6a7b8c905",
  "title": "SKF 6205-2RS Deep Groove Ball Bearing",
  "partNumber": "6205-2RS",
  "alternatePartNumbers": ["6205-2RSH", "6205LLU"],
  "brand": "SKF",
  "category": "bearings",
  "condition": "new",
  "description": "Sealed deep groove ball bearing suitable for conveyor rollers and electric motors.",
  "specifications": {
    "boreDiameter": "25 mm",
    "outerDiameter": "52 mm",
    "width": "15 mm",
    "sealType": "Rubber both sides (2RS)"
  },
  "images": ["https://res.cloudinary.com/spareroute/image/upload/v1/parts/skf_6205.jpg"],
  "unitPrice": 420,
  "currency": "INR",
  "stockQuantity": 24,
  "minOrderQuantity": 1,
  "packageWeightKg": 0.35,
  "packageDimensionsCm": { "length": 10, "width": 10, "height": 5 },
  "location": { "type": "Point", "coordinates": [79.0011, 21.1122] },
  "lastStockConfirmedAt": "2026-12-16T07:30:00.000Z",
  "isActive": true,
  "moderationStatus": "approved",
  "isDeleted": false,
  "createdAt": "2026-11-15T10:00:00.000Z",
  "updatedAt": "2026-12-16T07:30:00.000Z"
}
```

---

### 2.4 `partRequests`

**Purpose:** Captures urgent or scheduled spare-part requests created by factories when searching for a part or broadcasting to nearby suppliers.

| Field | Type | Required | Default | Validation / Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto | Primary key |
| `requestNumber` | `String` | Yes | Auto | Human-readable unique ID (e.g., `REQ-20261216-0042`) |
| `factoryOrgId` | `ObjectId` | Yes | — | Ref `organisations` |
| `createdBy` | `ObjectId` | Yes | — | Ref `users` |
| `partTitle` | `String` | Yes | — | 3–180 chars |
| `partNumber` | `String` | No | `null` | Uppercase trimmed |
| `brandPreference` | `String` | No | `null` | Optional preferred brand |
| `allowEquivalent` | `Boolean` | Yes | `true` | Whether alternative/equivalent parts may be quoted |
| `category` | `String` | Yes | — | Same enum as `supplierListings.category` |
| `quantity` | `Number` | Yes | — | Integer `>= 1` |
| `urgency` | `String` | Yes | `normal` | Enum: `normal`, `urgent`, `production_stopping` |
| `requiredBy` | `Date` | Yes | — | Must be in the future at creation |
| `maxBudgetPerUnit` | `Number` | No | `null` | `>= 0` |
| `description` | `String` | No | `""` | Technical notes / machine model |
| `images` | `Array<String>` | No | `[]` | Uploaded component/nameplate photos |
| `ocrExtractedText` | `String` | No | `null` | Raw text extracted by Smart Part Finder |
| `deliveryAddress` | `Object` | Yes | — | Snapshotted factory delivery address |
| `deliveryLocation` | `GeoJSON Point` | Yes | — | `{ type: "Point", coordinates: [lng, lat] }` |
| `searchRadiusKm` | `Number` | Yes | `50` | `5` to `250` km |
| `status` | `String` | Yes | `open` | Enum: `open`, `quoted`, `ordered`, `cancelled`, `expired` |
| `selectedQuotationId` | `ObjectId` | No | `null` | Ref `quotations` |
| `quotationCount` | `Number` | Yes | `0` | Denormalized counter |
| `createdAt` | `Date` | Yes | Auto | — |
| `updatedAt` | `Date` | Yes | Auto | — |

**Indexes:**
- `{ requestNumber: 1 }` (unique)
- `{ deliveryLocation: "2dsphere" }`
- `{ factoryOrgId: 1, status: 1, createdAt: -1 }`
- `{ status: 1, urgency: -1, category: 1, createdAt: -1 }`

**Example Document:**
```json
{
  "_id": "6760a1b2c3d4e5f6a7b8c930",
  "requestNumber": "REQ-20261216-0042",
  "factoryOrgId": "6760a1b2c3d4e5f6a7b8c910",
  "createdBy": "6760a1b2c3d4e5f6a7b8c901",
  "partTitle": "SKF 6205-2RS Bearing for Rolling Mill Conveyor",
  "partNumber": "6205-2RS",
  "brandPreference": "SKF",
  "allowEquivalent": true,
  "category": "bearings",
  "quantity": 4,
  "urgency": "production_stopping",
  "requiredBy": "2026-12-16T18:00:00.000Z",
  "maxBudgetPerUnit": 500,
  "description": "Line 2 main conveyor drive shaft bearing seized. Need immediate replacement.",
  "images": [],
  "ocrExtractedText": "SKF 6205-2RS ITALY",
  "deliveryAddress": {
    "line1": "Plot C-14, MIHAN SEZ",
    "city": "Nagpur",
    "industrialZone": "MIHAN",
    "state": "Maharashtra",
    "postalCode": "441108"
  },
  "deliveryLocation": { "type": "Point", "coordinates": [79.0432, 21.0598] },
  "searchRadiusKm": 50,
  "status": "quoted",
  "selectedQuotationId": null,
  "quotationCount": 2,
  "createdAt": "2026-12-16T09:30:00.000Z",
  "updatedAt": "2026-12-16T09:42:00.000Z"
}
```

---

### 2.5 `quotations`

**Purpose:** Stores supplier price, availability, lead-time, and equivalent-part proposals in response to a `partRequest`.

| Field | Type | Required | Default | Validation / Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto | Primary key |
| `partRequestId` | `ObjectId` | Yes | — | Ref `partRequests` |
| `supplierOrgId` | `ObjectId` | Yes | — | Ref `organisations` |
| `submittedBy` | `ObjectId` | Yes | — | Ref `users` |
| `supplierListingId` | `ObjectId` | No | `null` | Ref `supplierListings` (if linked to catalog) |
| `offeredPartTitle` | `String` | Yes | — | 3–180 chars |
| `offeredPartNumber` | `String` | Yes | — | Uppercase trimmed |
| `offeredBrand` | `String` | Yes | — | — |
| `isAlternativePart` | `Boolean` | Yes | `false` | True if substituting an equivalent part |
| `unitPrice` | `Number` | Yes | — | `>= 0` |
| `quantityAvailable` | `Number` | Yes | — | Integer `>= 1` |
| `estimatedPrepMinutes` | `Number` | Yes | `30` | Minutes until ready for driver pickup |
| `estimatedPackageWeightKg` | `Number` | Yes | — | `> 0` |
| `estimatedDimensionsCm` | `Object` | Yes | — | `{ length, width, height }` |
| `notes` | `String` | No | `""` | Max 1000 chars |
| `validUntil` | `Date` | Yes | — | Quotation expiry timestamp |
| `status` | `String` | Yes | `submitted` | Enum: `submitted`, `accepted`, `rejected`, `withdrawn`, `expired` |
| `responseTimeMinutes` | `Number` | Yes | — | Computed: `(createdAt - partRequest.createdAt) / 60000` |
| `createdAt` | `Date` | Yes | Auto | — |
| `updatedAt` | `Date` | Yes | Auto | — |

**Indexes:**
- `{ partRequestId: 1, supplierOrgId: 1 }` (unique active quote per supplier per request)
- `{ partRequestId: 1, status: 1, unitPrice: 1 }`
- `{ supplierOrgId: 1, status: 1, createdAt: -1 }`

**Example Document:**
```json
{
  "_id": "6760a1b2c3d4e5f6a7b8c940",
  "partRequestId": "6760a1b2c3d4e5f6a7b8c930",
  "supplierOrgId": "6760a1b2c3d4e5f6a7b8c915",
  "submittedBy": "6760a1b2c3d4e5f6a7b8c905",
  "supplierListingId": "6760a1b2c3d4e5f6a7b8c920",
  "offeredPartTitle": "SKF 6205-2RS Deep Groove Ball Bearing",
  "offeredPartNumber": "6205-2RS",
  "offeredBrand": "SKF",
  "isAlternativePart": false,
  "unitPrice": 410,
  "quantityAvailable": 24,
  "estimatedPrepMinutes": 15,
  "estimatedPackageWeightKg": 1.4,
  "estimatedDimensionsCm": { "length": 22, "width": 22, "height": 10 },
  "notes": "In stock at Hingna MIDC counter. Ready for immediate dispatch.",
  "validUntil": "2026-12-16T15:30:00.000Z",
  "status": "accepted",
  "responseTimeMinutes": 12,
  "createdAt": "2026-12-16T09:42:00.000Z",
  "updatedAt": "2026-12-16T09:50:00.000Z"
}
```

---

### 2.6 `orders`

**Purpose:** Represents a confirmed commercial procurement transaction between a factory and a supplier, tracking fulfilment state, pricing snapshot, and downtime metrics.

| Field | Type | Required | Default | Validation / Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto | Primary key |
| `orderNumber` | `String` | Yes | Auto | Unique human-readable ID (e.g., `ORD-20261216-0018`) |
| `idempotencyKey` | `String` | No | `null` | Client-supplied UUID to prevent duplicate order submission |
| `factoryOrgId` | `ObjectId` | Yes | — | Ref `organisations` |
| `supplierOrgId` | `ObjectId` | Yes | — | Ref `organisations` |
| `partRequestId` | `ObjectId` | No | `null` | Ref `partRequests` (null for direct catalog orders) |
| `quotationId` | `ObjectId` | No | `null` | Ref `quotations` |
| `supplierListingId` | `ObjectId` | No | `null` | Ref `supplierListings` |
| `createdBy` | `ObjectId` | Yes | — | Ref `users` (factory buyer) |
| `approvedBy` | `ObjectId` | No | `null` | Ref `users` (factory approver) |
| `itemSnapshot` | `Object` | Yes | — | `{ title, partNumber, brand, quantity, unitPrice, packageWeightKg, packageDimensionsCm }` |
| `pricing` | `Object` | Yes | — | `{ partsSubtotal, deliveryFee, platformFee, taxAmount, totalAmount, currency }` |
| `pickupAddress` | `Object` | Yes | — | Snapshotted supplier address + `location` |
| `deliveryAddress` | `Object` | Yes | — | Snapshotted factory address + `location` |
| `urgency` | `String` | Yes | `normal` | Enum: `normal`, `urgent`, `production_stopping` |
| `requiredBy` | `Date` | Yes | — | Delivery deadline |
| `status` | `String` | Yes | `confirmed` | Enum: `pending_payment`, `confirmed`, `preparing`, `ready_for_pickup`, `in_transit`, `delivered`, `completed`, `cancelled`, `disputed` |
| `deliveryId` | `ObjectId` | No | `null` | Ref `deliveries` |
| `paymentId` | `ObjectId` | No | `null` | Ref `payments` |
| `statusHistory` | `Array<Object>` | Yes | `[]` | `[{ status, changedBy, reason, changedAt }]` |
| `reportedDowntimeSavedMinutes` | `Number` | No | `null` | Factory-reported downtime avoided |
| `createdAt` | `Date` | Yes | Auto | — |
| `updatedAt` | `Date` | Yes | Auto | — |

**Indexes:**
- `{ orderNumber: 1 }` (unique)
- `{ idempotencyKey: 1 }` (unique, sparse)
- `{ factoryOrgId: 1, status: 1, createdAt: -1 }`
- `{ supplierOrgId: 1, status: 1, createdAt: -1 }`

**Example Document:**
```json
{
  "_id": "6760a1b2c3d4e5f6a7b8c950",
  "orderNumber": "ORD-20261216-0018",
  "idempotencyKey": "b7f9c120-4b2a-4c9a-9e3d-112233445566",
  "factoryOrgId": "6760a1b2c3d4e5f6a7b8c910",
  "supplierOrgId": "6760a1b2c3d4e5f6a7b8c915",
  "partRequestId": "6760a1b2c3d4e5f6a7b8c930",
  "quotationId": "6760a1b2c3d4e5f6a7b8c940",
  "supplierListingId": "6760a1b2c3d4e5f6a7b8c920",
  "createdBy": "6760a1b2c3d4e5f6a7b8c901",
  "approvedBy": "6760a1b2c3d4e5f6a7b8c901",
  "itemSnapshot": {
    "title": "SKF 6205-2RS Deep Groove Ball Bearing",
    "partNumber": "6205-2RS",
    "brand": "SKF",
    "quantity": 4,
    "unitPrice": 410,
    "packageWeightKg": 1.4,
    "packageDimensionsCm": { "length": 22, "width": 22, "height": 10 }
  },
  "pricing": {
    "partsSubtotal": 1640,
    "deliveryFee": 180,
    "platformFee": 50,
    "taxAmount": 336.6,
    "totalAmount": 2206.6,
    "currency": "INR"
  },
  "urgency": "production_stopping",
  "requiredBy": "2026-12-16T18:00:00.000Z",
  "status": "ready_for_pickup",
  "deliveryId": "6760a1b2c3d4e5f6a7b8c970",
  "paymentId": "6760a1b2c3d4e5f6a7b8c980",
  "statusHistory": [
    { "status": "confirmed", "changedBy": "6760a1b2c3d4e5f6a7b8c901", "reason": "Quotation accepted", "changedAt": "2026-12-16T09:50:00.000Z" },
    { "status": "ready_for_pickup", "changedBy": "6760a1b2c3d4e5f6a7b8c905", "reason": "Packed at counter", "changedAt": "2026-12-16T10:02:00.000Z" }
  ],
  "reportedDowntimeSavedMinutes": null,
  "createdAt": "2026-12-16T09:50:00.000Z",
  "updatedAt": "2026-12-16T10:02:00.000Z"
}
```

---

### 2.7 `drivers`

**Purpose:** Stores delivery partner profiles, identity/license verification documents, vehicle specifications, carrying capacity, and reliability metrics.

| Field | Type | Required | Default | Validation / Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto | Primary key |
| `userId` | `ObjectId` | Yes | — | Ref `users`, unique |
| `vehicleType` | `String` | Yes | — | Enum: `two_wheeler`, `three_wheeler`, `hatchback`, `pickup_van`, `mini_truck` |
| `vehicleRegistrationNo` | `String` | Yes | — | Uppercase trimmed, unique |
| `licenseNumber` | `String` | Yes | — | Uppercase trimmed |
| `licenseExpiry` | `Date` | Yes | — | Must be in the future |
| `maxWeightKg` | `Number` | Yes | — | `> 0` (e.g., 20 for two_wheeler, 500 for pickup_van) |
| `maxVolumeCm3` | `Number` | Yes | — | `> 0` |
| `verificationStatus` | `String` | Yes | `pending` | Enum: `pending`, `verified`, `rejected`, `suspended` |
| `verificationDocs` | `Array<Object>` | No | `[]` | `[{ docType: "DRIVING_LICENSE" | "VEHICLE_RC" | "ID_PROOF", fileUrl, uploadedAt }]` |
| `verifiedBy` | `ObjectId` | No | `null` | Ref `users` (admin) |
| `verifiedAt` | `Date` | No | `null` | — |
| `isAvailable` | `Boolean` | Yes | `true` | Driver online/offline toggle |
| `currentLocation` | `GeoJSON Point` | No | `null` | Updated only during active deliveries |
| `ratingAvg` | `Number` | Yes | `5.0` | `1.0` to `5.0` |
| `completedDeliveriesCount` | `Number` | Yes | `0` | Integer `>= 0` |
| `totalEarnings` | `Number` | Yes | `0` | `>= 0` |
| `isDeleted` | `Boolean` | Yes | `false` | Soft delete |
| `createdAt` | `Date` | Yes | Auto | — |
| `updatedAt` | `Date` | Yes | Auto | — |

**Indexes:**
- `{ userId: 1 }` (unique)
- `{ vehicleRegistrationNo: 1 }` (unique)
- `{ verificationStatus: 1, isAvailable: 1, maxWeightKg: 1 }`

**Example Document:**
```json
{
  "_id": "6760a1b2c3d4e5f6a7b8c960",
  "userId": "6760a1b2c3d4e5f6a7b8c908",
  "vehicleType": "pickup_van",
  "vehicleRegistrationNo": "MH31AB4521",
  "licenseNumber": "MH3120180045123",
  "licenseExpiry": "2030-05-20T00:00:00.000Z",
  "maxWeightKg": 500,
  "maxVolumeCm3": 1500000,
  "verificationStatus": "verified",
  "verificationDocs": [
    { "docType": "DRIVING_LICENSE", "fileUrl": "https://res.cloudinary.com/.../dl.jpg", "uploadedAt": "2026-11-10T09:00:00.000Z" }
  ],
  "verifiedBy": "6760a1b2c3d4e5f6a7b8c999",
  "verifiedAt": "2026-11-10T11:30:00.000Z",
  "isAvailable": true,
  "currentLocation": null,
  "ratingAvg": 4.9,
  "completedDeliveriesCount": 34,
  "totalEarnings": 14850,
  "isDeleted": false,
  "createdAt": "2026-11-10T08:55:00.000Z",
  "updatedAt": "2026-12-16T08:00:00.000Z"
}
```

---

### 2.8 `driverRoutes`

**Purpose:** Stores intended travel routes published by verified drivers, including origin, destination, departure time, max acceptable detour, and remaining carrying capacity.

| Field | Type | Required | Default | Validation / Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto | Primary key |
| `driverId` | `ObjectId` | Yes | — | Ref `drivers` |
| `originAddress` | `String` | Yes | — | Human-readable start location |
| `originLocation` | `GeoJSON Point` | Yes | — | `{ type: "Point", coordinates: [lng, lat] }` |
| `destinationAddress` | `String` | Yes | — | Human-readable end location |
| `destinationLocation` | `GeoJSON Point` | Yes | — | `{ type: "Point", coordinates: [lng, lat] }` |
| `routePolyline` | `String` | No | `null` | Encoded polyline from Maps provider (if available) |
| `routeBoundingBox` | `Object` | No | `null` | `{ minLng, minLat, maxLng, maxLat }` precomputed for fast filtering |
| `departureTime` | `Date` | Yes | — | Planned departure timestamp |
| `estimatedArrivalTime` | `Date` | Yes | — | Planned arrival timestamp |
| `maxDetourKm` | `Number` | Yes | `15` | `1` to `50` km |
| `availableWeightKg` | `Number` | Yes | — | `<= driver.maxWeightKg` |
| `availableVolumeCm3` | `Number` | Yes | — | `<= driver.maxVolumeCm3` |
| `status` | `String` | Yes | `scheduled` | Enum: `scheduled`, `active`, `completed`, `cancelled`, `expired` |
| `createdAt` | `Date` | Yes | Auto | — |
| `updatedAt` | `Date` | Yes | Auto | — |

**Indexes:**
- `{ originLocation: "2dsphere" }`
- `{ destinationLocation: "2dsphere" }`
- `{ status: 1, departureTime: 1, availableWeightKg: 1 }`
- `{ driverId: 1, status: 1 }`

**Example Document:**
```json
{
  "_id": "6760a1b2c3d4e5f6a7b8c965",
  "driverId": "6760a1b2c3d4e5f6a7b8c960",
  "originAddress": "Hingna MIDC, Nagpur",
  "originLocation": { "type": "Point", "coordinates": [78.9950, 21.1050] },
  "destinationAddress": "Butibori MIDC via MIHAN, Nagpur",
  "destinationLocation": { "type": "Point", "coordinates": [79.0020, 20.9300] },
  "routePolyline": null,
  "routeBoundingBox": { "minLng": 78.95, "minLat": 20.90, "maxLng": 79.10, "maxLat": 21.15 },
  "departureTime": "2026-12-16T10:30:00.000Z",
  "estimatedArrivalTime": "2026-12-16T11:45:00.000Z",
  "maxDetourKm": 12,
  "availableWeightKg": 250,
  "availableVolumeCm3": 800000,
  "status": "scheduled",
  "createdAt": "2026-12-16T08:30:00.000Z",
  "updatedAt": "2026-12-16T08:30:00.000Z"
}
```

---

### 2.9 `deliveries`

**Purpose:** Tracks the logistics lifecycle of an order, including route-matching offers, atomic driver assignment, OTP-verified pickup/delivery, detour metrics, and driver payout.

| Field | Type | Required | Default | Validation / Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto | Primary key |
| `orderId` | `ObjectId` | Yes | — | Ref `orders`, unique |
| `pickupLocation` | `GeoJSON Point` | Yes | — | Supplier coordinates |
| `dropoffLocation` | `GeoJSON Point` | Yes | — | Factory coordinates |
| `packageWeightKg` | `Number` | Yes | — | `> 0` |
| `packageVolumeCm3` | `Number` | Yes | — | `> 0` |
| `requiredBy` | `Date` | Yes | — | Delivery deadline |
| `status` | `String` | Yes | `matching` | Enum: `matching`, `offered`, `assigned`, `en_route_to_pickup`, `picked_up`, `in_transit`, `delivered`, `cancelled`, `failed` |
| `offers` | `Array<Object>` | No | `[]` | `[{ driverId, driverRouteId, detourKm, additionalMinutes, matchScore, payoutAmount, offerStatus: "pending"|"accepted"|"rejected"|"expired", offeredAt, expiresAt }]` |
| `assignedDriverId` | `ObjectId` | No | `null` | Ref `drivers` |
| `assignedRouteId` | `ObjectId` | No | `null` | Ref `driverRoutes` |
| `assignedAt` | `Date` | No | `null` | — |
| `pickupOtpHash` | `String` | No | `null` | Hashed 6-digit OTP (`select: false`) |
| `deliveryOtpHash` | `String` | No | `null` | Hashed 6-digit OTP (`select: false`) |
| `pickedUpAt` | `Date` | No | `null` | — |
| `deliveredAt` | `Date` | No | `null` | — |
| `proofOfDeliveryUrl` | `String` | No | `null` | Photo uploaded on delivery |
| `driverPayoutAmount` | `Number` | Yes | `0` | Agreed driver earnings (INR) |
| `estimatedDetourKm` | `Number` | No | `null` | — |
| `estimatedEta` | `Date` | No | `null` | — |
| `createdAt` | `Date` | Yes | Auto | — |
| `updatedAt` | `Date` | Yes | Auto | — |

**Indexes:**
- `{ orderId: 1 }` (unique)
- `{ assignedDriverId: 1, status: 1 }`
- `{ status: 1, requiredBy: 1 }`
- `{ "offers.driverId": 1, "offers.offerStatus": 1 }`

**Example Document:**
```json
{
  "_id": "6760a1b2c3d4e5f6a7b8c970",
  "orderId": "6760a1b2c3d4e5f6a7b8c950",
  "pickupLocation": { "type": "Point", "coordinates": [79.0011, 21.1122] },
  "dropoffLocation": { "type": "Point", "coordinates": [79.0432, 21.0598] },
  "packageWeightKg": 1.4,
  "packageVolumeCm3": 4840,
  "requiredBy": "2026-12-16T18:00:00.000Z",
  "status": "offered",
  "offers": [
    {
      "driverId": "6760a1b2c3d4e5f6a7b8c960",
      "driverRouteId": "6760a1b2c3d4e5f6a7b8c965",
      "detourKm": 4.2,
      "additionalMinutes": 11,
      "matchScore": 91.5,
      "payoutAmount": 150,
      "offerStatus": "pending",
      "offeredAt": "2026-12-16T10:02:05.000Z",
      "expiresAt": "2026-12-16T10:12:05.000Z"
    }
  ],
  "assignedDriverId": null,
  "assignedRouteId": null,
  "driverPayoutAmount": 150,
  "estimatedDetourKm": 4.2,
  "estimatedEta": "2026-12-16T11:05:00.000Z",
  "createdAt": "2026-12-16T10:02:00.000Z",
  "updatedAt": "2026-12-16T10:02:05.000Z"
}
```

---

### 2.10 `notifications`

**Purpose:** Stores in-app, email, and SMS notification records for all stakeholders with read-state tracking and automatic TTL cleanup.

| Field | Type | Required | Default | Validation / Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto | Primary key |
| `userId` | `ObjectId` | Yes | — | Ref `users` |
| `type` | `String` | Yes | — | Enum: `PART_REQUEST_NEW`, `QUOTATION_RECEIVED`, `ORDER_STATUS`, `DELIVERY_OFFER`, `DELIVERY_ASSIGNED`, `VERIFICATION_UPDATE`, `DISPUTE_UPDATE`, `STALE_INVENTORY` |
| `title` | `String` | Yes | — | Max 140 chars |
| `message` | `String` | Yes | — | Max 500 chars |
| `referenceType` | `String` | No | `null` | Enum: `partRequest`, `quotation`, `order`, `delivery`, `dispute`, `listing` |
| `referenceId` | `ObjectId` | No | `null` | Target document ID |
| `channels` | `Array<String>` | Yes | `["in_app"]` | `in_app`, `email`, `sms` |
| `isRead` | `Boolean` | Yes | `false` | — |
| `readAt` | `Date` | No | `null` | — |
| `expiresAt` | `Date` | Yes | `+90 days` | Used for MongoDB TTL index |
| `createdAt` | `Date` | Yes | Auto | — |

**Indexes:**
- `{ userId: 1, isRead: 1, createdAt: -1 }`
- `{ expiresAt: 1 }` (TTL index: `expireAfterSeconds: 0`)

---

### 2.11 `reviews`

**Purpose:** Stores verified post-completion ratings and feedback for suppliers and drivers to power the Supplier Reliability and Driver Rating systems.

| Field | Type | Required | Default | Validation / Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto | Primary key |
| `orderId` | `ObjectId` | Yes | — | Ref `orders` |
| `reviewerUserId` | `ObjectId` | Yes | — | Ref `users` |
| `targetType` | `String` | Yes | — | Enum: `supplier`, `driver` |
| `targetId` | `ObjectId` | Yes | — | Ref `organisations` (supplier) or `drivers` |
| `rating` | `Number` | Yes | — | Integer `1` to `5` |
| `comment` | `String` | No | `""` | Max 1000 chars |
| `createdAt` | `Date` | Yes | Auto | — |

**Indexes:**
- `{ orderId: 1, reviewerUserId: 1, targetType: 1 }` (unique — 1 review per target per order)
- `{ targetType: 1, targetId: 1, createdAt: -1 }`

---

### 2.12 `disputes`

**Purpose:** Manages order, part-quality, or delivery disputes raised by factories, suppliers, or drivers for admin resolution.

| Field | Type | Required | Default | Validation / Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto | Primary key |
| `disputeNumber` | `String` | Yes | Auto | Unique (e.g., `DSP-20261216-0003`) |
| `orderId` | `ObjectId` | Yes | — | Ref `orders` |
| `raisedByUserId` | `ObjectId` | Yes | — | Ref `users` |
| `category` | `String` | Yes | — | Enum: `wrong_part`, `damaged_in_transit`, `delayed_delivery`, `missing_quantity`, `payment_issue`, `other` |
| `description` | `String` | Yes | — | 10–2000 chars |
| `evidenceUrls` | `Array<String>` | No | `[]` | Photos/documents |
| `status` | `String` | Yes | `open` | Enum: `open`, `under_review`, `resolved`, `closed` |
| `assignedAdminId` | `ObjectId` | No | `null` | Ref `users` |
| `resolutionNotes` | `String` | No | `null` | Max 2000 chars |
| `resolvedAt` | `Date` | No | `null` | — |
| `createdAt` | `Date` | Yes | Auto | — |
| `updatedAt` | `Date` | Yes | Auto | — |

**Indexes:**
- `{ disputeNumber: 1 }` (unique)
- `{ orderId: 1 }`
- `{ status: 1, createdAt: -1 }`

---

### 2.13 `payments`

**Purpose:** Tracks payment intents, gateway transactions, and settlement statuses for orders. (Gateway-agnostic; provider-specific webhook payloads stored in `providerMeta`.)

| Field | Type | Required | Default | Validation / Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto | Primary key |
| `orderId` | `ObjectId` | Yes | — | Ref `orders`, unique |
| `payerOrgId` | `ObjectId` | Yes | — | Ref `organisations` (factory) |
| `amount` | `Number` | Yes | — | `> 0` |
| `currency` | `String` | Yes | `INR` | ISO-4217 |
| `paymentMethod` | `String` | Yes | `gateway` | Enum: `gateway`, `invoice_net30`, `upi`, `bank_transfer` |
| `providerName` | `String` | No | `null` | e.g., `razorpay`, `stripe` (marked for integration) |
| `providerOrderId` | `String` | No | `null` | Gateway order/intent ID |
| `providerPaymentId` | `String` | No | `null` | Gateway transaction ID |
| `status` | `String` | Yes | `pending` | Enum: `pending`, `authorized`, `captured`, `failed`, `refunded` |
| `paidAt` | `Date` | No | `null` | — |
| `createdAt` | `Date` | Yes | Auto | — |
| `updatedAt` | `Date` | Yes | Auto | — |

**Indexes:**
- `{ orderId: 1 }` (unique)
- `{ providerOrderId: 1 }` (sparse)
- `{ payerOrgId: 1, status: 1, createdAt: -1 }`

---

### 2.14 `auditLogs`

**Purpose:** Immutable security and compliance log recording sensitive state changes (verifications, role changes, order status overrides, dispute resolutions, login anomalies).

| Field | Type | Required | Default | Validation / Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes | Auto | Primary key |
| `actorUserId` | `ObjectId` | No | `null` | Ref `users` (`null` for system jobs) |
| `actorRole` | `String` | Yes | — | `factory`, `supplier`, `driver`, `admin`, `system` |
| `action` | `String` | Yes | — | e.g., `ORG_VERIFIED`, `DRIVER_SUSPENDED`, `ORDER_CANCELLED`, `DISPUTE_RESOLVED` |
| `targetCollection` | `String` | Yes | — | Collection name |
| `targetId` | `ObjectId` | No | `null` | Affected document ID |
| `metadata` | `Mixed` | No | `{}` | Before/after summary (never store passwords/OTPs/tokens) |
| `ipAddress` | `String` | No | `null` | Client IP |
| `userAgent` | `String` | No | `null` | Client User-Agent |
| `createdAt` | `Date` | Yes | Auto | — |

**Indexes:**
- `{ targetCollection: 1, targetId: 1, createdAt: -1 }`
- `{ actorUserId: 1, createdAt: -1 }`
- `{ action: 1, createdAt: -1 }`
