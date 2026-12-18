# UdyogMitra — Backend Deployment Guide (Render) (`BACKEND_DEPLOYMENT.md`)

- **Platform:** Render Web Service (Node.js 20+)
- **Root Directory:** `backend`
- **Build Command:** `npm ci && npm run build` (`tsc`)
- **Start Command:** `npm start` (`node dist/server.js`)
- **Health Check Path:** `/health` (returns `{ success: true, data: { status: "healthy", environment, database, supabaseConfigured, timestamp } }`)
- **Graceful Shutdown:** Handles `SIGTERM` and `SIGINT` in `backend/src/server.ts`.

## Required Environment Variables
- `NODE_ENV=production`
- `PORT=5000` (or Render-assigned `PORT`)
- `CLIENT_ORIGIN=https://<your-vercel-domain>`
- `SUPABASE_URL=https://<your-project-ref>.supabase.co`
- `SUPABASE_ANON_KEY=<your-supabase-anon-key>`
- `SUPABASE_SERVICE_ROLE_KEY=<your-supabase-service-role-key>`
- `MAPS_PROVIDER_API_KEY=<optional-maps-api-key>`
