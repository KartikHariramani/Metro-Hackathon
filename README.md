# SpareRoute — *The Missing Spare Part*

> **Metro-Hackathon** | Industrial Spare-Parts Discovery, Procurement & Route-Matched Delivery Platform

When a critical industrial component (bearing, sensor, belt, motor, or valve) fails, an entire factory production line can grind to a halt. Often, the exact replacement part is already sitting in stock at a nearby supplier or industrial zone—but factories lack a fast, trusted way to discover it and get it delivered immediately.

**SpareRoute** solves this on the **MERN stack** by connecting three stakeholders through **intelligent route-based delivery matching**:

1. **Factories / Maintenance Teams** — Search nearby verified stock, use OCR-assisted nameplate lookup, broadcast urgent part requests (`normal`, `urgent`, `production_stopping`), compare supplier quotations, place orders, and track OTP-verified deliveries.
2. **Local Suppliers** — Publish spare-part inventories with package dimensions and stock freshness confirmation, receive real-time urgent requests, submit quotations, and fulfil orders without maintaining a dedicated fleet.
3. **Local Drivers / Delivery Partners** — Publish intended travel routes (e.g., Hingna MIDC → Butibori via MIHAN), receive paid delivery offers matching their existing corridor with minimal detour, and earn incremental income.

---

## Key Differentiator: Intelligent Route-Based Delivery Matching

Instead of dispatching empty dedicated vehicles, SpareRoute matches urgent orders to **verified drivers already travelling along compatible routes**:

- Filters by vehicle type, carrying capacity (weight & volume), and departure/arrival windows.
- Computes baseline vs. detour distance and additional travel time.
- Ranks eligible drivers and uses atomic assignment guards to prevent double-booking.
- Enforces end-to-end chain of custody with 6-digit Pickup & Delivery OTPs.

---

## Technology Stack (MERN Modular Monolith)

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React.js, TypeScript, React Router, Tailwind CSS, Axios, Context API |
| **Backend** | Node.js, Express.js, REST API (`/api/v1`), Socket.IO, Argon2id, JWT + HttpOnly Refresh Cookies, Zod |
| **Database** | MongoDB (Replica Set for ACID transactions), Mongoose ODM, `2dsphere` Geospatial & Text Indexes |
| **Integrations** | Maps & Geocoding Adapter, Cloudinary (images/docs), Tesseract.js (OCR-assisted lookup), Email/SMS OTP Adapter, Payment Adapter (optional for MVP) |

---

## Implementation Documentation

This repository is currently in the **architecture & specification phase**. Complete implementation-ready blueprints are available below:

| Document | Description |
| :--- | :--- |
| [**IMPLEMENTATION_PLAN.md**](./IMPLEMENTATION_PLAN.md) | Master blueprint: product requirements, functional specs, route-matching algorithm & pseudocode, smart features, frontend/backend structure, security, testing, and DevOps. |
| [**DATABASE_SCHEMA.md**](./DATABASE_SCHEMA.md) | Detailed MongoDB schema for all 14 collections, `ObjectId` relationships, `2dsphere`/compound indexes, stock concurrency, and JSON examples. |
| [**API_DOCUMENTATION.md**](./API_DOCUMENTATION.md) | Endpoint-by-endpoint `/api/v1` REST API specification across 15 modules, standard envelopes, validation rules, and error codes. |
| [**SYSTEM_ARCHITECTURE.md**](./SYSTEM_ARCHITECTURE.md) | Modular monolith architecture, Socket.IO rooms/events, external integration matrix, and 6 Mermaid workflow/lifecycle diagrams. |
| [**DEVELOPMENT_ROADMAP.md**](./DEVELOPMENT_ROADMAP.md) | 10 dependency-ordered milestones, testing gates, Definitions of Done, and 11 measurable project acceptance criteria. |

---

## Next Steps

1. Review the [Development Roadmap](./DEVELOPMENT_ROADMAP.md) starting at **Milestone 1: Project Setup and Architecture**.
2. Scaffold `client/` (Vite + React + TypeScript + Tailwind CSS) and `server/` (Express + Mongoose + Socket.IO).
3. Finalise MVP provider selections (Maps/Geocoding API, SMS gateway, and MVP payment mode) listed in Section 14.2 of [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md).
