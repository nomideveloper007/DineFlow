# DineFlow — Phase 1 Status

- [x] Standalone TanStack Start + Vite + Nitro SSR setup (disconnected from Lovable).
- [x] Sequential Supabase PostgreSQL migrations, RLS policies, triggers, and transactional RPCs (`supabase/migrations/`).
- [x] Centralized server-side authorization (`getCurrentUser`, `isPlatformAdmin`, `requirePlatformAdmin`, `getRestaurantMembership`, `requireRestaurantRole`, `canAccessRestaurant`, `canAccessBranch`), rate limiting, and CSRF/origin enforcement.
- [x] Modular backend services & REST APIs (`authentication`, `platform-admin`, `restaurants`, `branches`, `memberships`, `invitations`) + Resend HTTP email delivery with dev fallback.
- [x] Premium light SaaS UI screens (Login, Forgot Password, Invitation Acceptance, Super Admin Dashboard/Restaurants/Create/Details/Users, Owner Dashboard/Branches/Staff/Settings).
- [x] Automated unit, routing, and multi-tenant security integration tests (28/28 passing) + Playwright E2E smoke suite (`tests/e2e/phase1-smoke.spec.ts`).
- [ ] Operator environment connection: populate `.env` with your live Supabase credentials (and optional `RESEND_API_KEY`) and execute live database + browser E2E verification.
