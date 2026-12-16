# UdyogMitra (उद्योगमित्र) — System Architecture (`SYSTEM_ARCHITECTURE.md`)

> **Architecture:** Independent React/Vite Frontend + Modular Express/TypeScript Backend + Supabase PostgreSQL & Auth

```mermaid
flowchart TD
    FE["Frontend: React + TypeScript + Tailwind (Vercel)"] -->|HTTPS REST /api/v1| BE["Backend: Express + TypeScript + Socket.IO (Render)"]
    FE -->|Supabase JS Client Auth| SUPA_AUTH["Supabase Auth"]
    BE -->|Validate JWT + Privileged Queries| SUPA_DB[("Supabase PostgreSQL + PostGIS + RLS")]
    BE -->|Real-Time Rooms| WS["Socket.IO (user, org, order)"]
    BE -->|Adapter| MAPS["Maps / Road Distance Adapter"]
    BE -->|Adapter| OCR["Nameplate OCR Adapter"]
```

## Key Architectural Decisions
- **Independent Deployment:** `frontend/` and `backend/` have separate `package.json` files, `.env.example` configs, and build pipelines (`tsc -b && vite build` and `tsc`).
- **Security:** `SUPABASE_SERVICE_ROLE_KEY` is strictly confined to `backend/`. Frontend uses `VITE_SUPABASE_ANON_KEY` and sends Bearer tokens to Express, which validates every token via `supabaseAdmin.auth.getUser(token)`.
- **UI Design Language:** Fixed vertical left sidebar, rounded-pill active navigation, large `rounded-2xl` content cards with soft pastel accents and blue offset shadows (`4px 4px 0px #1D4ED8`).
