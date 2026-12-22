-- DineFlow Phase 2 RLS & Privilege Boundary Smoke Checks
-- Execute against a test Supabase database after applying migration 20261222000001_dineflow_phase2_tables_qr_sessions.sql.

DO $$
DECLARE
  v_table text;
  v_rls boolean;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'restaurant_tables',
    'qr_tokens',
    'customer_sessions',
    'session_verifications',
    'security_events',
    'table_session_events'
  ]
  LOOP
    SELECT relrowsecurity INTO v_rls
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = v_table;

    IF NOT COALESCE(v_rls, false) THEN
      RAISE EXCEPTION 'Row Level Security is NOT enabled on public.%', v_table;
    END IF;

    IF has_table_privilege('anon', format('public.%I', v_table), 'SELECT')
       OR has_table_privilege('anon', format('public.%I', v_table), 'INSERT')
       OR has_table_privilege('anon', format('public.%I', v_table), 'UPDATE')
       OR has_table_privilege('anon', format('public.%I', v_table), 'DELETE') THEN
      RAISE EXCEPTION 'anon role must NOT have direct table privileges on public.%', v_table;
    END IF;
  END LOOP;

  -- Verify authenticated users cannot read raw token hashes
  IF has_column_privilege('authenticated', 'public.qr_tokens', 'token_hash', 'SELECT') THEN
    RAISE EXCEPTION 'authenticated role must NOT have SELECT privilege on qr_tokens.token_hash';
  END IF;

  IF has_column_privilege('authenticated', 'public.customer_sessions', 'session_token_hash', 'SELECT') THEN
    RAISE EXCEPTION 'authenticated role must NOT have SELECT privilege on customer_sessions.session_token_hash';
  END IF;

  -- Verify authenticated users cannot directly mutate qr_tokens, customer_sessions, session_verifications, security_events, or table_session_events
  IF has_table_privilege('authenticated', 'public.qr_tokens', 'INSERT')
     OR has_table_privilege('authenticated', 'public.customer_sessions', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.session_verifications', 'INSERT')
     OR has_table_privilege('authenticated', 'public.security_events', 'INSERT')
     OR has_table_privilege('authenticated', 'public.table_session_events', 'INSERT') THEN
    RAISE EXCEPTION 'authenticated role must NOT have direct write privileges on security-sensitive Phase 2 tables';
  END IF;
END
$$;
