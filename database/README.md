# UdyogMitra — Supabase PostgreSQL Database Setup

## Migrations
1. Open your **Supabase Project → SQL Editor**.
2. Run [`migrations/001_initial_schema.sql`](./migrations/001_initial_schema.sql) to create enums, all 14 relational tables, PostGIS `GEOGRAPHY(POINT, 4326)` columns, indexes, and the `atomic_decrement_stock` RPC.
3. Run [`migrations/002_rls_policies.sql`](./migrations/002_rls_policies.sql) to enable Row Level Security (RLS) and role/organisation isolation policies.

## Admin Bootstrap
After registering your admin user via Supabase Auth (`/api/v1/auth/register` or Supabase Dashboard), promote them in SQL Editor:
```sql
UPDATE profiles SET role = 'admin', verification_status = 'verified' WHERE email = 'admin@udyogmitra.in';
```
