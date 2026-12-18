# UdyogMitra — Frontend Deployment Guide (Vercel) (`FRONTEND_DEPLOYMENT.md`)

- **Platform:** Vercel (or Netlify / Cloudflare Pages)
- **Root Directory:** `frontend`
- **Install Command:** `npm ci`
- **Build Command:** `npm run build` (`tsc -b && vite build`)
- **Output Directory:** `dist`
- **SPA Routing:** Configured via [`frontend/vercel.json`](../frontend/vercel.json) (`/(.*) -> /index.html`).

## Required Environment Variables
Set in Vercel Project Settings (never include `SUPABASE_SERVICE_ROLE_KEY`):
- `VITE_API_BASE_URL=https://<your-backend-domain>/api/v1`
- `VITE_SOCKET_URL=https://<your-backend-domain>`
- `VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co`
- `VITE_SUPABASE_ANON_KEY=<your-supabase-anon-key>`
