# DineFlow — Multi-Tenant Restaurant SaaS Platform (Phase 1)

Enterprise multi-tenant restaurant onboarding and branch operations platform built with **TanStack Start**, **React 19**, **TypeScript (strict)**, **Tailwind CSS v4**, **shadcn/ui**, **Supabase (PostgreSQL + Auth + RLS)**, **React Hook Form**, **Zod**, **Vitest**, and **Playwright**.

## Phase 1 Setup & Run Commands

1. **Install dependencies**

   ```sh
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your Supabase project credentials:
   - `VITE_SUPABASE_PROJECT_ID` / `SUPABASE_PROJECT_ID`
   - `VITE_SUPABASE_URL` / `SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only; never exposed to browser bundles)
   - `DATABASE_URL`
   - `APP_URL` (defaults to `http://localhost:5173`)
   - `INITIAL_SUPER_ADMIN_EMAIL` (optional one-time Super Admin bootstrap email when zero platform admins exist)
   - `RESEND_API_KEY` & `INVITATION_FROM_EMAIL` (optional; falls back to returning a copyable one-time invite URL in dev mode)

3. **Apply sequential database migrations & optional bootstrap seed**
   Run the SQL files in order in your Supabase SQL Editor (or via `supabase db push`):
   - `supabase/migrations/20261221000001_dineflow_phase1_foundation.sql`
   - `supabase/migrations/20261221000002_admin_reissue_owner_invitation.sql`
   - Optional: `supabase/seed.sql` (or use `INITIAL_SUPER_ADMIN_EMAIL` in `.env`)
   - Optional RLS verification: `supabase/tests/phase1_rls_smoke.sql`

4. **Start development server**

   ```sh
   npm run dev
   ```

5. **Verification & Testing**
   ```sh
   npm run lint
   npm run typecheck
   npm test
   npm run build
   npm run test:e2e
   ```
