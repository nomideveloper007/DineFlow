-- Sequential Migration 00004: DineFlow Phase 3 — Menu Management (Categories, Items, Variants, Modifiers, Branch Availability, Storage & RLS)

-- 1. Menu Categories
CREATE TABLE IF NOT EXISTS public.menu_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  description text CHECK (description IS NULL OR char_length(description) <= 500),
  image_url text CHECK (image_url IS NULL OR char_length(image_url) <= 1000),
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  is_active boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS menu_categories_restaurant_name_active_uniq
  ON public.menu_categories (restaurant_id, lower(btrim(name)))
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS menu_categories_restaurant_sort_idx
  ON public.menu_categories (restaurant_id, sort_order ASC, created_at ASC);

-- 2. Menu Items
CREATE TABLE IF NOT EXISTS public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  category_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
  short_description text CHECK (short_description IS NULL OR char_length(short_description) <= 240),
  description text CHECK (description IS NULL OR char_length(description) <= 2000),
  image_url text CHECK (image_url IS NULL OR char_length(image_url) <= 1000),
  pricing_mode text NOT NULL DEFAULT 'fixed' CHECK (pricing_mode IN ('fixed', 'variant')),
  base_price numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (base_price >= 0),
  preparation_time_minutes integer NOT NULL DEFAULT 15 CHECK (preparation_time_minutes BETWEEN 1 AND 240),
  dietary_labels text[] NOT NULL DEFAULT ARRAY[]::text[],
  is_active boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT menu_items_category_tenant_fkey
    FOREIGN KEY (restaurant_id, category_id)
    REFERENCES public.menu_categories(restaurant_id, id)
    ON DELETE RESTRICT,
  UNIQUE (restaurant_id, id)
);

CREATE INDEX IF NOT EXISTS menu_items_restaurant_category_idx
  ON public.menu_items (restaurant_id, category_id, sort_order ASC, created_at ASC);

CREATE INDEX IF NOT EXISTS menu_items_restaurant_active_idx
  ON public.menu_items (restaurant_id, is_active, archived_at);

-- 3. Item Variants
CREATE TABLE IF NOT EXISTS public.item_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  price numeric(10, 2) NOT NULL CHECK (price >= 0),
  sku text CHECK (sku IS NULL OR char_length(btrim(sku)) <= 64),
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  is_active boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT item_variants_item_tenant_fkey
    FOREIGN KEY (restaurant_id, menu_item_id)
    REFERENCES public.menu_items(restaurant_id, id)
    ON DELETE RESTRICT,
  UNIQUE (restaurant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS item_variants_item_name_active_uniq
  ON public.item_variants (menu_item_id, lower(btrim(name)))
  WHERE is_active = true AND archived_at IS NULL;

CREATE INDEX IF NOT EXISTS item_variants_item_sort_idx
  ON public.item_variants (restaurant_id, menu_item_id, sort_order ASC);

-- 4. Modifier Groups
CREATE TABLE IF NOT EXISTS public.modifier_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  selection_type text NOT NULL DEFAULT 'single' CHECK (selection_type IN ('single', 'multiple')),
  min_selections integer NOT NULL DEFAULT 0 CHECK (min_selections >= 0),
  max_selections integer NOT NULL DEFAULT 1 CHECK (max_selections >= 1),
  is_required boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  is_active boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT modifier_groups_selection_bounds CHECK (
    max_selections >= min_selections
    AND (selection_type <> 'single' OR max_selections = 1)
    AND (NOT is_required OR min_selections >= 1)
  ),
  UNIQUE (restaurant_id, id)
);

CREATE INDEX IF NOT EXISTS modifier_groups_restaurant_sort_idx
  ON public.modifier_groups (restaurant_id, sort_order ASC, created_at ASC);

-- 5. Modifier Options
CREATE TABLE IF NOT EXISTS public.modifier_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  modifier_group_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  additional_price numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (additional_price >= 0),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT modifier_options_group_tenant_fkey
    FOREIGN KEY (restaurant_id, modifier_group_id)
    REFERENCES public.modifier_groups(restaurant_id, id)
    ON DELETE CASCADE,
  UNIQUE (restaurant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS modifier_options_group_name_active_uniq
  ON public.modifier_options (modifier_group_id, lower(btrim(name)))
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS modifier_options_group_sort_idx
  ON public.modifier_options (restaurant_id, modifier_group_id, sort_order ASC);

-- 6. Menu Item <-> Modifier Group Join Table (strictly tenant-safe via composite FKs)
CREATE TABLE IF NOT EXISTS public.menu_item_modifier_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL,
  modifier_group_id uuid NOT NULL,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT menu_item_modifier_groups_item_tenant_fkey
    FOREIGN KEY (restaurant_id, menu_item_id)
    REFERENCES public.menu_items(restaurant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT menu_item_modifier_groups_group_tenant_fkey
    FOREIGN KEY (restaurant_id, modifier_group_id)
    REFERENCES public.modifier_groups(restaurant_id, id)
    ON DELETE CASCADE,
  UNIQUE (menu_item_id, modifier_group_id)
);

CREATE INDEX IF NOT EXISTS menu_item_modifier_groups_item_idx
  ON public.menu_item_modifier_groups (restaurant_id, menu_item_id, sort_order ASC);

-- 7. Branch-Specific Menu Item Availability
CREATE TABLE IF NOT EXISTS public.branch_menu_item_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL,
  menu_item_id uuid NOT NULL,
  is_available boolean NOT NULL DEFAULT true,
  unavailable_reason text CHECK (unavailable_reason IS NULL OR char_length(unavailable_reason) <= 300),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT branch_availability_branch_tenant_fkey
    FOREIGN KEY (restaurant_id, branch_id)
    REFERENCES public.branches(restaurant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT branch_availability_item_tenant_fkey
    FOREIGN KEY (restaurant_id, menu_item_id)
    REFERENCES public.menu_items(restaurant_id, id)
    ON DELETE CASCADE,
  UNIQUE (branch_id, menu_item_id)
);

CREATE INDEX IF NOT EXISTS branch_availability_branch_idx
  ON public.branch_menu_item_availability (restaurant_id, branch_id, is_available);

-- Updated_at Triggers
DROP TRIGGER IF EXISTS menu_categories_updated_at ON public.menu_categories;
CREATE TRIGGER menu_categories_updated_at
  BEFORE UPDATE ON public.menu_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS menu_items_updated_at ON public.menu_items;
CREATE TRIGGER menu_items_updated_at
  BEFORE UPDATE ON public.menu_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS item_variants_updated_at ON public.item_variants;
CREATE TRIGGER item_variants_updated_at
  BEFORE UPDATE ON public.item_variants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS modifier_groups_updated_at ON public.modifier_groups;
CREATE TRIGGER modifier_groups_updated_at
  BEFORE UPDATE ON public.modifier_groups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS modifier_options_updated_at ON public.modifier_options;
CREATE TRIGGER modifier_options_updated_at
  BEFORE UPDATE ON public.modifier_options
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS branch_availability_updated_at ON public.branch_menu_item_availability;
CREATE TRIGGER branch_availability_updated_at
  BEFORE UPDATE ON public.branch_menu_item_availability
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Atomic RPC: Safely Archive or Delete Category (with optional item reassignment)
CREATE OR REPLACE FUNCTION public.remove_menu_category(
  p_actor_id uuid,
  p_category_id uuid,
  p_target_category_id uuid DEFAULT NULL,
  p_mode text DEFAULT 'archive'
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_category public.menu_categories%ROWTYPE;
  v_target public.menu_categories%ROWTYPE;
  v_restaurant_status text;
  v_active_item_count integer;
  v_any_item_count integer;
  v_moved_count integer := 0;
BEGIN
  IF p_mode NOT IN ('archive', 'delete') THEN
    RAISE EXCEPTION 'Invalid category removal mode';
  END IF;

  SELECT * INTO v_category FROM public.menu_categories WHERE id = p_category_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Category not found';
  END IF;

  SELECT status INTO v_restaurant_status FROM public.restaurants WHERE id = v_category.restaurant_id;
  IF NOT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = p_actor_id) THEN
    IF v_restaurant_status <> 'active' THEN
      RAISE EXCEPTION 'Restaurant is not active' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.restaurant_members
      WHERE restaurant_id = v_category.restaurant_id
        AND user_id = p_actor_id
        AND role IN ('owner', 'manager')
        AND status = 'active'
    ) THEN
      RAISE EXCEPTION 'Not authorized to modify menu categories' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF p_target_category_id IS NOT NULL THEN
    IF p_target_category_id = p_category_id THEN
      RAISE EXCEPTION 'Target category must be different from the category being removed';
    END IF;
    SELECT * INTO v_target
    FROM public.menu_categories
    WHERE id = p_target_category_id
      AND restaurant_id = v_category.restaurant_id
      AND archived_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Target category not found in this restaurant';
    END IF;

    UPDATE public.menu_items
      SET category_id = p_target_category_id, updated_at = now()
      WHERE category_id = p_category_id AND restaurant_id = v_category.restaurant_id;
    GET DIAGNOSTICS v_moved_count = ROW_COUNT;
  END IF;

  SELECT count(*) INTO v_active_item_count
  FROM public.menu_items
  WHERE category_id = p_category_id AND is_active = true AND archived_at IS NULL;

  IF v_active_item_count > 0 THEN
    RAISE EXCEPTION 'Cannot remove category containing % active item(s). Move or deactivate them first.', v_active_item_count;
  END IF;

  IF p_mode = 'delete' THEN
    SELECT count(*) INTO v_any_item_count FROM public.menu_items WHERE category_id = p_category_id;
    IF v_any_item_count > 0 THEN
      RAISE EXCEPTION 'Category still has archived items attached. Archive the category or move items first.';
    END IF;
    DELETE FROM public.menu_categories WHERE id = p_category_id;
  ELSE
    UPDATE public.menu_categories
      SET is_active = false, archived_at = now(), updated_at = now()
      WHERE id = p_category_id;
  END IF;

  INSERT INTO public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_category.restaurant_id,
    p_actor_id,
    CASE WHEN p_mode = 'delete' THEN 'menu_category.deleted' ELSE 'menu_category.archived' END,
    'menu_category',
    p_category_id,
    jsonb_build_object('moved_items_count', v_moved_count, 'target_category_id', p_target_category_id)
  );

  RETURN jsonb_build_object('category_id', p_category_id, 'mode', p_mode, 'moved_items_count', v_moved_count);
END
$$;

-- Enable Row Level Security on all Phase 3 tables
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modifier_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modifier_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_item_modifier_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branch_menu_item_availability ENABLE ROW LEVEL SECURITY;

-- RLS Policies (strictly tenant-scoped; Phase 1 & Phase 2 policies untouched)
DROP POLICY IF EXISTS menu_categories_select_tenant ON public.menu_categories;
CREATE POLICY menu_categories_select_tenant ON public.menu_categories
  FOR SELECT TO authenticated
  USING ((SELECT public.is_platform_admin()) OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff', 'kitchen'])));

DROP POLICY IF EXISTS menu_categories_write_owner_manager ON public.menu_categories;
CREATE POLICY menu_categories_write_owner_manager ON public.menu_categories
  FOR ALL TO authenticated
  USING ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])))
  WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])));

DROP POLICY IF EXISTS menu_items_select_tenant ON public.menu_items;
CREATE POLICY menu_items_select_tenant ON public.menu_items
  FOR SELECT TO authenticated
  USING ((SELECT public.is_platform_admin()) OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff', 'kitchen'])));

DROP POLICY IF EXISTS menu_items_write_owner_manager ON public.menu_items;
CREATE POLICY menu_items_write_owner_manager ON public.menu_items
  FOR ALL TO authenticated
  USING ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])))
  WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])));

DROP POLICY IF EXISTS item_variants_select_tenant ON public.item_variants;
CREATE POLICY item_variants_select_tenant ON public.item_variants
  FOR SELECT TO authenticated
  USING ((SELECT public.is_platform_admin()) OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff', 'kitchen'])));

DROP POLICY IF EXISTS item_variants_write_owner_manager ON public.item_variants;
CREATE POLICY item_variants_write_owner_manager ON public.item_variants
  FOR ALL TO authenticated
  USING ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])))
  WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])));

DROP POLICY IF EXISTS modifier_groups_select_tenant ON public.modifier_groups;
CREATE POLICY modifier_groups_select_tenant ON public.modifier_groups
  FOR SELECT TO authenticated
  USING ((SELECT public.is_platform_admin()) OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff', 'kitchen'])));

DROP POLICY IF EXISTS modifier_groups_write_owner_manager ON public.modifier_groups;
CREATE POLICY modifier_groups_write_owner_manager ON public.modifier_groups
  FOR ALL TO authenticated
  USING ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])))
  WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])));

DROP POLICY IF EXISTS modifier_options_select_tenant ON public.modifier_options;
CREATE POLICY modifier_options_select_tenant ON public.modifier_options
  FOR SELECT TO authenticated
  USING ((SELECT public.is_platform_admin()) OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff', 'kitchen'])));

DROP POLICY IF EXISTS modifier_options_write_owner_manager ON public.modifier_options;
CREATE POLICY modifier_options_write_owner_manager ON public.modifier_options
  FOR ALL TO authenticated
  USING ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])))
  WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])));

DROP POLICY IF EXISTS menu_item_modifier_groups_select_tenant ON public.menu_item_modifier_groups;
CREATE POLICY menu_item_modifier_groups_select_tenant ON public.menu_item_modifier_groups
  FOR SELECT TO authenticated
  USING ((SELECT public.is_platform_admin()) OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff', 'kitchen'])));

DROP POLICY IF EXISTS menu_item_modifier_groups_write_owner_manager ON public.menu_item_modifier_groups;
CREATE POLICY menu_item_modifier_groups_write_owner_manager ON public.menu_item_modifier_groups
  FOR ALL TO authenticated
  USING ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])))
  WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])));

DROP POLICY IF EXISTS branch_availability_select_tenant ON public.branch_menu_item_availability;
CREATE POLICY branch_availability_select_tenant ON public.branch_menu_item_availability
  FOR SELECT TO authenticated
  USING ((SELECT public.is_platform_admin()) OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff', 'kitchen'])));

DROP POLICY IF EXISTS branch_availability_write_owner_manager ON public.branch_menu_item_availability;
CREATE POLICY branch_availability_write_owner_manager ON public.branch_menu_item_availability
  FOR ALL TO authenticated
  USING ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])))
  WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])));

-- Explicit Privilege Boundaries (zero anon access)
REVOKE ALL ON public.menu_categories, public.menu_items, public.item_variants,
  public.modifier_groups, public.modifier_options, public.menu_item_modifier_groups,
  public.branch_menu_item_availability
  FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.menu_categories, public.menu_items,
  public.item_variants, public.modifier_groups, public.modifier_options,
  public.menu_item_modifier_groups, public.branch_menu_item_availability
  TO authenticated;

GRANT ALL ON public.menu_categories, public.menu_items, public.item_variants,
  public.modifier_groups, public.modifier_options, public.menu_item_modifier_groups,
  public.branch_menu_item_availability
  TO service_role;

REVOKE EXECUTE ON FUNCTION public.remove_menu_category(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remove_menu_category(uuid, uuid, uuid, text) TO service_role;

-- Supabase Storage Bucket & Policies for Menu Images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'menu-images',
  'menu-images',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS: Public read for menu-images; writes/deletes strictly scoped to {restaurant_id}/* for authorized owners/managers
DROP POLICY IF EXISTS menu_images_public_read ON storage.objects;
CREATE POLICY menu_images_public_read ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'menu-images');

DROP POLICY IF EXISTS menu_images_tenant_insert ON storage.objects;
CREATE POLICY menu_images_tenant_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'menu-images'
    AND (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    AND (
      (SELECT public.is_platform_admin())
      OR (SELECT public.has_restaurant_role(((storage.foldername(name))[1])::uuid, ARRAY['owner', 'manager']))
    )
  );

DROP POLICY IF EXISTS menu_images_tenant_delete ON storage.objects;
CREATE POLICY menu_images_tenant_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'menu-images'
    AND (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    AND (
      (SELECT public.is_platform_admin())
      OR (SELECT public.has_restaurant_role(((storage.foldername(name))[1])::uuid, ARRAY['owner', 'manager']))
    )
  );
