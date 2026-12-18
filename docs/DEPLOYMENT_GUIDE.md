# UdyogMitra — Deployment Overview (`DEPLOYMENT_GUIDE.md`)

UdyogMitra deploys as three independently managed components:
1. **Database & Auth:** Supabase PostgreSQL + PostGIS + Auth → see [SUPABASE_SETUP.md](./SUPABASE_SETUP.md)
2. **Backend API & Socket.IO:** Express + TypeScript on Render → see [BACKEND_DEPLOYMENT.md](./BACKEND_DEPLOYMENT.md)
3. **Frontend SPA:** React + Vite + Tailwind on Vercel → see [FRONTEND_DEPLOYMENT.md](./FRONTEND_DEPLOYMENT.md)
