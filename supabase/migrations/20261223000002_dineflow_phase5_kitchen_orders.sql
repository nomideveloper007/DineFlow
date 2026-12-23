-- Sequential Migration 00006: DineFlow Phase 5 — Kitchen Display System, Order Status History, Atomic Transitions & Realtime

-- 1. Order Status History (Audit Trail)
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL,
  order_id uuid NOT NULL,
  previous_status text CHECK (
    previous_status IS NULL
    OR previous_status IN ('placed', 'confirmed', 'preparing', 'ready', 'served', 'cancelled')
  ),
  new_status text NOT NULL CHECK (
    new_status IN ('placed', 'confirmed', 'preparing', 'ready', 'served', 'cancelled')
  ),
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reason text CHECK (reason IS NULL OR char_length(reason) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_status_history_branch_tenant_fkey
    FOREIGN KEY (restaurant_id, branch_id)
    REFERENCES public.branches(restaurant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT order_status_history_order_tenant_fkey
    FOREIGN KEY (restaurant_id, order_id)
    REFERENCES public.orders(restaurant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS order_status_history_order_created_idx
  ON public.order_status_history (order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS order_status_history_restaurant_branch_idx
  ON public.order_status_history (restaurant_id, branch_id, created_at DESC);

-- 2. Atomic Order Status Transition RPC with Row-Level Locking & Audit Trail
CREATE OR REPLACE FUNCTION public.transition_order_status(
  p_restaurant_id uuid,
  p_order_id uuid,
  p_actor_id uuid,
  p_new_status text,
  p_expected_current_status text DEFAULT NULL,
  p_reason text DEFAULT NULL
)
RETURNS TABLE(
  order_id uuid,
  previous_status text,
  new_status text,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_updated_at timestamptz;
BEGIN
  SELECT *
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
    AND restaurant_id = p_restaurant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF p_expected_current_status IS NOT NULL AND v_order.status <> p_expected_current_status THEN
    RAISE EXCEPTION 'CONCURRENT_STATUS_CONFLICT' USING ERRCODE = '40001';
  END IF;

  IF NOT (
    (v_order.status = 'placed' AND p_new_status IN ('confirmed', 'cancelled'))
    OR (v_order.status = 'confirmed' AND p_new_status IN ('preparing', 'cancelled'))
    OR (v_order.status = 'preparing' AND p_new_status IN ('ready', 'cancelled'))
    OR (v_order.status = 'ready' AND p_new_status = 'served')
  ) THEN
    RAISE EXCEPTION 'INVALID_STATUS_TRANSITION' USING ERRCODE = '22023';
  END IF;

  UPDATE public.orders
  SET status = p_new_status,
      updated_at = now()
  WHERE id = v_order.id
    AND restaurant_id = p_restaurant_id
  RETURNING orders.updated_at INTO v_updated_at;

  INSERT INTO public.order_status_history (
    restaurant_id,
    branch_id,
    order_id,
    previous_status,
    new_status,
    changed_by,
    reason
  )
  VALUES (
    v_order.restaurant_id,
    v_order.branch_id,
    v_order.id,
    v_order.status,
    p_new_status,
    p_actor_id,
    NULLIF(btrim(COALESCE(p_reason, '')), '')
  );

  RETURN QUERY SELECT v_order.id, v_order.status, p_new_status, v_updated_at;
END;
$$;

-- 3. RLS & Explicit Privileges for order_status_history
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS order_status_history_select_tenant ON public.order_status_history;
CREATE POLICY order_status_history_select_tenant ON public.order_status_history
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff', 'kitchen']))
  );

REVOKE ALL ON public.order_status_history FROM anon, authenticated;
GRANT SELECT ON public.order_status_history TO authenticated;
GRANT ALL ON public.order_status_history TO service_role;

REVOKE EXECUTE ON FUNCTION public.transition_order_status(uuid, uuid, uuid, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transition_order_status(uuid, uuid, uuid, text, text, text)
  TO service_role;

-- 4. Enable Supabase Realtime for orders (RLS orders_select_tenant enforces tenant isolation)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;
