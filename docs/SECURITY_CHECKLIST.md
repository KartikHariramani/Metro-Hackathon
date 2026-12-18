# UdyogMitra — Security Audit & Checklist (`SECURITY_CHECKLIST.md`)

| Control | Status | Details |
| :--- | :--- | :--- |
| **Service-Role Key Isolation** | Pass | `SUPABASE_SERVICE_ROLE_KEY` used only in `backend/src/config/supabase.ts`; absent from `frontend/` |
| **JWT Token Validation** | Pass | Every protected Express route validates Supabase Bearer token via `supabaseAdmin.auth.getUser(token)` |
| **Role-Based Access Control** | Pass | `requireRole(...)` & `requireVerifiedEntity` enforced server-side |
| **Row Level Security (RLS)** | Pass (SQL) | `002_rls_policies.sql` + `009_rls_new_tables.sql` cover all 25 tables |
| **Static Uploads Protection** | Fixed | `/uploads` protected by `requireAuth` in `backend/src/app.ts`; MIME/size limits in `upload.ts` |
| **CORS & Security Headers** | Pass | `helmet()` + explicit `CLIENT_ORIGIN` CORS allowlist |
| **Rate Limiting** | Pass | `express-rate-limit` applied on `/api/v1/auth/*` |
| **Secrets in Git** | Pass | `.env` ignored by `.gitignore`; `.env.example` contains placeholders only |
| **Graceful Shutdown** | Pass | `SIGTERM` and `SIGINT` handlers in `backend/src/server.ts` |
