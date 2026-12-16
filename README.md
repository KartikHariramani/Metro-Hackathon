# UdyogMitra (उद्योगमित्र) — *Your Industrial Supply & Logistics Partner.*

> **Metro-Hackathon** | Industrial Spare-Parts Discovery, Procurement & Route-Matched Delivery Platform

UdyogMitra connects **Factories**, **Local Industrial Suppliers**, **Local Delivery Drivers**, and **Platform Administrators** to solve *The Missing Spare Part* problem.

## Repository Structure

```text
UdyogMitra/
├── frontend/          # Independent React + TypeScript + Vite + Tailwind CSS app (Vercel)
├── backend/           # Independent Node.js + Express + TypeScript + Socket.IO API (Render)
├── database/          # Supabase PostgreSQL + PostGIS migrations & RLS policies
└── docs/              # Architecture, Schema, API, and Roadmap documentation
```

## Technology Stack

- **Frontend:** React.js, TypeScript, Vite, Tailwind CSS, React Router, Axios, Lucide React, Recharts, `@supabase/supabase-js`
- **Backend:** Node.js, Express.js, TypeScript, Socket.IO, Zod, Helmet, Winston, `@supabase/supabase-js`
- **Database & Auth:** Supabase PostgreSQL, PostGIS, Row Level Security (RLS), Supabase Auth, Supabase Storage

## Documentation Index

- [docs/IMPLEMENTATION_PLAN.md](./docs/IMPLEMENTATION_PLAN.md)
- [docs/SYSTEM_ARCHITECTURE.md](./docs/SYSTEM_ARCHITECTURE.md)
- [docs/DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md)
- [docs/API_DOCUMENTATION.md](./docs/API_DOCUMENTATION.md)
- [docs/DEVELOPMENT_ROADMAP.md](./docs/DEVELOPMENT_ROADMAP.md)
- [database/README.md](./database/README.md)

## Independent Local & Production Setup

1. **Database:** Apply `database/migrations/001_initial_schema.sql` and `002_rls_policies.sql` in your Supabase SQL Editor.
2. **Backend (`backend/`):** Copy `.env.example` → `.env`, set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, then run `npm install && npm run build && npm start` (or `npm run dev`).
3. **Frontend (`frontend/`):** Copy `.env.example` → `.env`, set `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, then run `npm install && npm run build` (or `npm run dev`).
