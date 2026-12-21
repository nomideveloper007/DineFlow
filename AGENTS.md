# DineFlow Agent Guidelines

- Stack: TanStack Start (`@tanstack/react-start`), React 19, Tailwind CSS v4, Supabase (`@supabase/supabase-js`), and Drizzle (`drizzle-kit`).
- Secrets & credentials belong in `.env` (untracked); keep `.env.example` updated with placeholder variable names only.
- Server-only code using `SUPABASE_SERVICE_ROLE_KEY` must remain in `*.server.ts` modules or server handlers and never be imported into client bundles.
