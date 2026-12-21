-- Seed script for DineFlow Phase 1
-- Replace admin@dineflow.example.com with your verified Super Admin email address
-- (or set INITIAL_SUPER_ADMIN_EMAIL in your .env file to claim initial Super Admin access after sign-in).

INSERT INTO public.platform_admin_bootstrap (id, email)
VALUES (1, 'admin@dineflow.example.com')
ON CONFLICT (id) DO NOTHING;
