# UdyogMitra (उद्योगमित्र) — Industrial Spare-Parts & Logistics Platform

> Metro-Hackathon | Zero-tech spare-part discovery, procurement & route-matched delivery for traditional factories (Nagpur / MIHAN / Butibori MIDC).

---

## 📖 What This Project Solves

Traditional factory owners keep records on paper or rough spreadsheets and won't spend a week uploading inventory into a dashboard. When a critical spare part fails, the production line stops — costing thousands per hour — and the part often sits in stock at a neighbouring factory or dealer, but nobody knows.

UdyogMitra flips the marketplace backwards: **demand-first SOS broadcast**, zero inventory upload needed, mechanic-friendly WhatsApp/SMS replies, register-photo AI onboarding, borrow-and-replace IOUs, corridor-relay bus logistics, and transaction-funded refer & earn.

---

## 🗂️ Repository Structure

```
UdyogMitra/
├── frontend/          # React + TypeScript + Vite + Tailwind CSS (Vercel)
├── backend/           # Node.js + Express + TypeScript + Socket.IO (Render)
├── database/          # Supabase PostgreSQL + PostGIS migrations
└── README.md
```

---

## 🚀 Quick Start (for new members)

### Prerequisites
- Node.js 20 LTS+
- npm
- A Supabase project (free tier works)

### 1. Clone the repo
```bash
git clone <your-repo-url>
cd Metro-Hackathon
```

### 2. Set up Supabase database
1. Go to [supabase.com](https://supabase.com) → sign in → **New Project**.
2. Go to **Project Settings → API** and copy:
   - Project URL
   - `anon public` key
   - `service_role` secret key
3. In the Supabase dashboard, open **SQL Editor**.
4. Run the database schema — choose **either** option:

   **Option A (recommended — one paste):**
   Open `database/migrations/000_full_schema.sql`, copy all its contents, paste into the SQL Editor, and click **Run** once.

   **Option B (individual files):**
   Run these files in order, one at a time (paste contents, click Run):
   - `database/migrations/001_initial_schema.sql`
   - `database/migrations/002_rls_policies.sql`
   - `database/migrations/003_sos_broadcasts.sql`
   - `database/migrations/004_driver_locations.sql`
   - `database/migrations/005_register_scans.sql`
   - `database/migrations/006_borrow_loans.sql`
   - `database/migrations/007_corridor_relay.sql`
   - `database/migrations/008_referral_earn.sql`

   `Success. No rows returned` is expected for DDL migrations. "Policy already exists" errors are safe to ignore.

### 3. Create environment files

**`backend/.env`** (create from `backend/.env.example`)
```env
PORT=5000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-anon-public-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-secret-key
MAPS_PROVIDER_API_KEY=
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
WHATSAPP_ENABLED=false
SMS_ENABLED=false
```

**`frontend/.env`** (create from `frontend/.env.example`)
```env
VITE_API_BASE_URL=http://localhost:5000/api/v1
VITE_SOCKET_URL=http://localhost:5000
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

### 4. Install dependencies
```bash
# Backend
cd backend
npm install

# Frontend (new terminal)
cd frontend
npm install
```

### 5. Run the dev servers

**Terminal A — Backend:**
```bash
cd backend
npm run dev      # http://localhost:5000
```

**Terminal B — Frontend:**
```bash
cd frontend
npm run dev      # http://localhost:5173
```

Verify backend: open `http://localhost:5000/api/v1/health` → should return JSON `{ success: true }`.

### 6. Register & test
- Open `http://localhost:5173`
- Register as **factory** or **supplier** (if Supabase rate-limits emails, wait ~1 hour or use a different email)
- Login and complete organisation onboarding

---

## 🧩 Features & Routes

| Feature | Path | Who |
|---------|------|-----|
| SOS Broadcast (red button, voice/photo, blast, downtime ticker) | `/sos` | Factory |
| Live Delivery Tracking | `/track/:id` | Factory / Supplier / Driver |
| Register-Photo AI Scan | `/register-scan` | Supplier |
| Borrow & Replace 48h IOU | `/borrow` | Factory |
| Corridor Relay (Tier 1 + Tier 2 bus) | `/corridor` | Factory |
| Refer & Earn | `/referrals` | All roles |

---

## 🛠️ Available Scripts

**Backend (`backend/`)**
- `npm run dev` — start dev server with tsx
- `npm run build` — TypeScript compile
- `npm start` — run compiled server
- `npm run typecheck` — `tsc --noEmit`
- `npm test` — Jest test suite

**Frontend (`frontend/`)**
- `npm run dev` — Vite dev server
- `npm run build` — TypeScript + Vite build
- `npm run preview` — preview production build
- `npm run typecheck` — `tsc --noEmit`

---

## 🔐 Environment Variables

| Var | Where | Description |
|-----|-------|-------------|
| `SUPABASE_URL` | backend + frontend | Supabase project URL |
| `SUPABASE_ANON_KEY` | backend + frontend | Supabase anon (public) key |
| `SUPABASE_SERVICE_ROLE_KEY` | backend only | Supabase service role secret |
| `VITE_API_BASE_URL` | frontend | Backend API base URL |
| `VITE_SOCKET_URL` | frontend | Socket.IO server URL |
| `WHATSAPP_ENABLED` | backend | Set `true` to enable real WhatsApp blasts |
| `SMS_ENABLED` | backend | Set `true` to enable real SMS blasts |

---

## 🧪 Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router, Axios, Socket.IO-client, Lucide React
- **Backend:** Node.js, Express, TypeScript, Socket.IO, Zod, Supabase JS, Winston
- **Database:** Supabase PostgreSQL + PostGIS, Row Level Security (RLS)

---

## 👥 For Team Members

1. Clone the repo to your local machine.
2. Create your own Supabase project (do not share production credentials).
3. Copy `.env.example` → `.env` in both `backend/` and `frontend/` and fill in your Supabase keys.
4. Apply all 8 SQL migrations in Supabase SQL Editor.
5. Run `npm install` in both `backend/` and `frontend/`.
6. Run `npm run dev` in both folders.
7. Open `http://localhost:5173` and start building.

---

## 📝 Notes

- WhatsApp/SMS blasts are stubbed by default (logged to console + `sos_notification_log` table). Enable `WHATSAPP_ENABLED=true`/`SMS_ENABLED=true` in `backend/.env` for real delivery.
- Register-Photo AI parsing uses a simulated extractor (sample stock lines) — wire up Tesseract.js for production OCR.
- Borrow UPI hold is mock authorization — integrate a real UPI gateway for production.
- Referral credits are awarded via `POST /referrals/credit` after a referred factory completes a paid order; payment gateway (Razorpay) isn't integrated yet.

---

## 📄 License

MIT