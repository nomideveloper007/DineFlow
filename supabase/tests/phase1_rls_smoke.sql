-- DineFlow Phase 1 RLS & Constraint Smoke Checks
-- Execute against a test Supabase database to verify RLS is enabled and direct anon/authenticated privilege boundaries hold.

DO $$
DECLARE
  v_table text;
  v_rls boolean;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'user_profiles',
    'platform_admins',
    'platform_admin_bootstrap',
    'restaurants',
    'restaurant_members',
    'branches',
    'restaurant_invitations',
    'audit_logs'
  ]
  LOOP
    SELECT relrowsecurity INTO v_rls
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = v_table;

    IF NOT COALESCE(v_rls, false) THEN
      RAISE EXCEPTION 'Row Level Security is NOT enabled on public.%', v_table;
    END IF;
  END LOOP;

  -- Verify authenticated users cannot directly insert into restaurants, platform_admins, or audit_logs
  IF has_table_privilege('authenticated', 'public.restaurants', 'INSERT') THEN
    RAISE EXCEPTION 'authenticated role must NOT have direct INSERT privilege on public.restaurants';
  END IF;

  IF has_table_privilege('authenticated', 'public.platform_admins', 'INSERT') THEN
    RAISE EXCEPTION 'authenticated role must NOT have direct INSERT privilege on public.platform_admins';
  END IF;

  IF has_table_privilege('authenticated', 'public.audit_logs', 'INSERT') THEN
    RAISE EXCEPTION 'authenticated role must NOT have direct INSERT privilege on public.audit_logs';
  END IF;

  -- Verify authenticated users cannot SELECT token_hash from restaurant_invitations
  IF has_column_privilege('authenticated', 'public.restaurant_invitations', 'token_hash', 'SELECT') THEN
    RAISE EXCEPTION 'authenticated role must NOT have SELECT privilege on restaurant_invitations.token_hash';
  END IF;
END
$$;
