-- Sequential Migration 00005: DineFlow Phase 4 — Customer Ordering, Orders, Order Items, Snapshots, Idempotency & RLS

-- 1. Extend restaurants & branches with ordering toggles and fee/branding configuration
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS ordering_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS logo_url text CHECK (logo_url IS NULL OR char_length(logo_url) <= 1000),
  ADD COLUMN IF NOT EXISTS tax_rate_percent numeric(5, 2) NOT NULL DEFAULT 0.00
    CHECK (tax_rate_percent BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS service_charge_percent numeric(5, 2) NOT NULL DEFAULT 0.00
    CHECK (service_charge_percent BETWEEN 0 AND 100);

ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS ordering_enabled boolean NOT NULL DEFAULT true;

-- 2. Orders
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  branch_id uuid NOT NULL,
  table_id uuid NOT NULL,
  guest_session_id uuid NOT NULL,
  order_number text NOT NULL CHECK (char_length(btrim(order_number)) BETWEEN 3 AND 40),
  idempotency_key text NOT NULL CHECK (char_length(btrim(idempotency_key)) BETWEEN 16 AND 128),
  status text NOT NULL DEFAULT 'placed'
    CHECK (status IN ('placed', 'confirmed', 'preparing', 'ready', 'served', 'cancelled')),
  payment_method text NOT NULL
    CHECK (payment_method IN ('cash_at_table', 'cash_at_counter')),
  payment_status text NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'paid', 'void')),
  subtotal numeric(10, 2) NOT NULL CHECK (subtotal >= 0),
  tax_amount numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (tax_amount >= 0),
  service_charge numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (service_charge >= 0),
  total_amount numeric(10, 2) NOT NULL CHECK (total_amount >= 0),
  customer_note text CHECK (customer_note IS NULL OR char_length(customer_note) <= 500),
  placed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_branch_tenant_fkey
    FOREIGN KEY (restaurant_id, branch_id)
    REFERENCES public.branches(restaurant_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT orders_table_tenant_fkey
    FOREIGN KEY (restaurant_id, branch_id, table_id)
    REFERENCES public.restaurant_tables(restaurant_id, branch_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT orders_guest_session_tenant_fkey
    FOREIGN KEY (restaurant_id, branch_id, guest_session_id)
    REFERENCES public.customer_sessions(restaurant_id, branch_id, id)
    ON DELETE RESTRICT,
  UNIQUE (restaurant_id, id),
  UNIQUE (restaurant_id, order_number),
  UNIQUE (guest_session_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS orders_restaurant_branch_created_idx
  ON public.orders (restaurant_id, branch_id, created_at DESC);

CREATE INDEX IF NOT EXISTS orders_guest_session_created_idx
  ON public.orders (guest_session_id, created_at DESC);

CREATE INDEX IF NOT EXISTS orders_restaurant_status_created_idx
  ON public.orders (restaurant_id, status, created_at DESC);

-- 3. Order Items (immutable menu snapshots)
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  menu_item_id uuid NOT NULL,
  item_name_snapshot text NOT NULL CHECK (char_length(btrim(item_name_snapshot)) BETWEEN 1 AND 160),
  pricing_mode_snapshot text NOT NULL CHECK (pricing_mode_snapshot IN ('fixed', 'variant')),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 50),
  base_unit_price numeric(10, 2) NOT NULL CHECK (base_unit_price >= 0),
  modifier_unit_total numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (modifier_unit_total >= 0),
  unit_price numeric(10, 2) NOT NULL CHECK (unit_price >= 0),
  line_total numeric(10, 2) NOT NULL CHECK (line_total >= 0),
  special_instructions text CHECK (special_instructions IS NULL OR char_length(special_instructions) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_items_order_tenant_fkey
    FOREIGN KEY (restaurant_id, order_id)
    REFERENCES public.orders(restaurant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT order_items_menu_item_tenant_fkey
    FOREIGN KEY (restaurant_id, menu_item_id)
    REFERENCES public.menu_items(restaurant_id, id)
    ON DELETE RESTRICT,
  UNIQUE (restaurant_id, id)
);

CREATE INDEX IF NOT EXISTS order_items_order_idx
  ON public.order_items (restaurant_id, order_id, created_at ASC);

-- 4. Order Item Variants (immutable variant snapshot)
CREATE TABLE IF NOT EXISTS public.order_item_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  item_variant_id uuid NOT NULL,
  variant_name_snapshot text NOT NULL CHECK (char_length(btrim(variant_name_snapshot)) BETWEEN 1 AND 100),
  unit_price_snapshot numeric(10, 2) NOT NULL CHECK (unit_price_snapshot >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_item_variants_order_item_tenant_fkey
    FOREIGN KEY (restaurant_id, order_item_id)
    REFERENCES public.order_items(restaurant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT order_item_variants_variant_tenant_fkey
    FOREIGN KEY (restaurant_id, item_variant_id)
    REFERENCES public.item_variants(restaurant_id, id)
    ON DELETE RESTRICT,
  UNIQUE (order_item_id)
);

-- 5. Order Item Modifiers (immutable modifier snapshots)
CREATE TABLE IF NOT EXISTS public.order_item_modifiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  modifier_group_id uuid NOT NULL,
  modifier_option_id uuid NOT NULL,
  group_name_snapshot text NOT NULL CHECK (char_length(btrim(group_name_snapshot)) BETWEEN 1 AND 120),
  option_name_snapshot text NOT NULL CHECK (char_length(btrim(option_name_snapshot)) BETWEEN 1 AND 120),
  additional_price_snapshot numeric(10, 2) NOT NULL CHECK (additional_price_snapshot >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_item_modifiers_order_item_tenant_fkey
    FOREIGN KEY (restaurant_id, order_item_id)
    REFERENCES public.order_items(restaurant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT order_item_modifiers_group_tenant_fkey
    FOREIGN KEY (restaurant_id, modifier_group_id)
    REFERENCES public.modifier_groups(restaurant_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT order_item_modifiers_option_tenant_fkey
    FOREIGN KEY (restaurant_id, modifier_option_id)
    REFERENCES public.modifier_options(restaurant_id, id)
    ON DELETE RESTRICT,
  UNIQUE (order_item_id, modifier_option_id)
);

CREATE INDEX IF NOT EXISTS order_item_modifiers_item_idx
  ON public.order_item_modifiers (restaurant_id, order_item_id);

-- Updated_at trigger on orders
DROP TRIGGER IF EXISTS orders_updated_at ON public.orders;
CREATE TRIGGER orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Atomic Transactional Order Creation RPC (idempotent per guest_session_id + idempotency_key)
CREATE OR REPLACE FUNCTION public.create_guest_order(
  p_restaurant_id uuid,
  p_branch_id uuid,
  p_table_id uuid,
  p_guest_session_id uuid,
  p_idempotency_key text,
  p_order_number text,
  p_payment_method text,
  p_subtotal numeric,
  p_tax_amount numeric,
  p_service_charge numeric,
  p_total_amount numeric,
  p_customer_note text,
  p_items jsonb
)
RETURNS TABLE(order_id uuid, deduplicated boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing_order_id uuid;
  v_order_id uuid;
  v_item jsonb;
  v_order_item_id uuid;
  v_mod jsonb;
BEGIN
  -- Serialize retries for the same guest session + idempotency key
  PERFORM pg_advisory_xact_lock(hashtext(p_guest_session_id::text || ':' || p_idempotency_key));

  SELECT id INTO v_existing_order_id
  FROM public.orders
  WHERE guest_session_id = p_guest_session_id
    AND idempotency_key = p_idempotency_key;

  IF v_existing_order_id IS NOT NULL THEN
    RETURN QUERY SELECT v_existing_order_id, true;
    RETURN;
  END IF;

  INSERT INTO public.orders (
    restaurant_id,
    branch_id,
    table_id,
    guest_session_id,
    order_number,
    idempotency_key,
    status,
    payment_method,
    payment_status,
    subtotal,
    tax_amount,
    service_charge,
    total_amount,
    customer_note
  )
  VALUES (
    p_restaurant_id,
    p_branch_id,
    p_table_id,
    p_guest_session_id,
    p_order_number,
    p_idempotency_key,
    'placed',
    p_payment_method,
    'pending',
    p_subtotal,
    p_tax_amount,
    p_service_charge,
    p_total_amount,
    NULLIF(btrim(COALESCE(p_customer_note, '')), '')
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    INSERT INTO public.order_items (
      order_id,
      restaurant_id,
      menu_item_id,
      item_name_snapshot,
      pricing_mode_snapshot,
      quantity,
      base_unit_price,
      modifier_unit_total,
      unit_price,
      line_total,
      special_instructions
    )
    VALUES (
      v_order_id,
      p_restaurant_id,
      (v_item->>'menu_item_id')::uuid,
      v_item->>'item_name_snapshot',
      v_item->>'pricing_mode_snapshot',
      (v_item->>'quantity')::integer,
      (v_item->>'base_unit_price')::numeric(10, 2),
      (v_item->>'modifier_unit_total')::numeric(10, 2),
      (v_item->>'unit_price')::numeric(10, 2),
      (v_item->>'line_total')::numeric(10, 2),
      NULLIF(btrim(COALESCE(v_item->>'special_instructions', '')), '')
    )
    RETURNING id INTO v_order_item_id;

    IF (v_item ? 'variant') AND jsonb_typeof(v_item->'variant') = 'object' THEN
      INSERT INTO public.order_item_variants (
        order_item_id,
        restaurant_id,
        item_variant_id,
        variant_name_snapshot,
        unit_price_snapshot
      )
      VALUES (
        v_order_item_id,
        p_restaurant_id,
        (v_item->'variant'->>'item_variant_id')::uuid,
        v_item->'variant'->>'variant_name_snapshot',
        (v_item->'variant'->>'unit_price_snapshot')::numeric(10, 2)
      );
    END IF;

    IF (v_item ? 'modifiers') AND jsonb_typeof(v_item->'modifiers') = 'array' THEN
      FOR v_mod IN SELECT * FROM jsonb_array_elements(v_item->'modifiers')
      LOOP
        INSERT INTO public.order_item_modifiers (
          order_item_id,
          restaurant_id,
          modifier_group_id,
          modifier_option_id,
          group_name_snapshot,
          option_name_snapshot,
          additional_price_snapshot
        )
        VALUES (
          v_order_item_id,
          p_restaurant_id,
          (v_mod->>'modifier_group_id')::uuid,
          (v_mod->>'modifier_option_id')::uuid,
          v_mod->>'group_name_snapshot',
          v_mod->>'option_name_snapshot',
          (v_mod->>'additional_price_snapshot')::numeric(10, 2)
        );
      END LOOP;
    END IF;
  END LOOP;

  RETURN QUERY SELECT v_order_id, false;
END;
$$;

-- RLS
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_item_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_item_modifiers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS orders_select_tenant ON public.orders;
CREATE POLICY orders_select_tenant ON public.orders
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff', 'kitchen']))
  );

DROP POLICY IF EXISTS order_items_select_tenant ON public.order_items;
CREATE POLICY order_items_select_tenant ON public.order_items
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff', 'kitchen']))
  );

DROP POLICY IF EXISTS order_item_variants_select_tenant ON public.order_item_variants;
CREATE POLICY order_item_variants_select_tenant ON public.order_item_variants
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff', 'kitchen']))
  );

DROP POLICY IF EXISTS order_item_modifiers_select_tenant ON public.order_item_modifiers;
CREATE POLICY order_item_modifiers_select_tenant ON public.order_item_modifiers
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff', 'kitchen']))
  );

-- Explicit Privilege Boundaries (zero anon access; guest writes go through server-validated RPC)
REVOKE ALL ON public.orders, public.order_items, public.order_item_variants, public.order_item_modifiers
  FROM anon, authenticated;

GRANT SELECT ON public.orders, public.order_items, public.order_item_variants, public.order_item_modifiers
  TO authenticated;

GRANT ALL ON public.orders, public.order_items, public.order_item_variants, public.order_item_modifiers
  TO service_role;

REVOKE EXECUTE ON FUNCTION public.create_guest_order(
  uuid, uuid, uuid, uuid, text, text, text, numeric, numeric, numeric, numeric, text, jsonb
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_guest_order(
  uuid, uuid, uuid, uuid, text, text, text, numeric, numeric, numeric, numeric, text, jsonb
) TO service_role;
