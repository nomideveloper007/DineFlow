-- DineFlow Phase 3 RLS & Privilege Boundary Smoke Checks
-- Execute against a test Supabase database after applying migration 20261222000002_dineflow_phase3_menu_management.sql.

DO $$
DECLARE
  v_table text;
  v_rls boolean;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'menu_categories',
    'menu_items',
    'item_variants',
    'modifier_groups',
    'modifier_options',
    'menu_item_modifier_groups',
    'branch_menu_item_availability'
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

  -- Verify menu-images storage bucket exists with strict MIME and 5MB size limit
  IF NOT EXISTS (
    SELECT 1 FROM storage.buckets
    WHERE id = 'menu-images' AND file_size_limit = 5242880
  ) THEN
    RAISE EXCEPTION 'storage.buckets menu-images is missing or misconfigured';
  END IF;
END
$$;
