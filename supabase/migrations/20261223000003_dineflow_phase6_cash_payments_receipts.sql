-- Sequential Migration 00007: DineFlow Phase 6 — Cash Payment Management, Immutable Ledger & Digital Receipts

-- 1. Extend orders.payment_status to support refunds
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_payment_status_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_status_check
  CHECK (payment_status IN ('pending', 'paid', 'void', 'refunded', 'partially_refunded'));

-- 2. Payments Table (one completed payment record per order)
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  branch_id uuid NOT NULL,
  order_id uuid NOT NULL,
  receipt_number text NOT NULL CHECK (char_length(btrim(receipt_number)) BETWEEN 4 AND 48),
  idempotency_key text NOT NULL CHECK (char_length(btrim(idempotency_key)) BETWEEN 16 AND 128),
  payment_method text NOT NULL CHECK (payment_method IN ('cash_at_table', 'cash_at_counter')),
  amount numeric(10, 2) NOT NULL CHECK (amount >= 0),
  amount_received numeric(10, 2) NOT NULL CHECK (amount_received >= 0),
  change_amount numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (change_amount >= 0),
  refunded_amount numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (refunded_amount >= 0),
  payment_status text NOT NULL DEFAULT 'paid'
    CHECK (payment_status IN ('paid', 'partially_refunded', 'refunded')),
  received_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  refunded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  refunded_at timestamptz,
  refund_reason text CHECK (refund_reason IS NULL OR char_length(refund_reason) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payments_branch_tenant_fkey
    FOREIGN KEY (restaurant_id, branch_id)
    REFERENCES public.branches(restaurant_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT payments_order_tenant_fkey
    FOREIGN KEY (restaurant_id, order_id)
    REFERENCES public.orders(restaurant_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT payments_received_covers_amount
    CHECK (amount_received >= amount),
  CONSTRAINT payments_refund_within_amount
    CHECK (refunded_amount <= amount),
  UNIQUE (restaurant_id, id),
  UNIQUE (order_id),
  UNIQUE (restaurant_id, receipt_number),
  UNIQUE (restaurant_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS payments_restaurant_branch_received_idx
  ON public.payments (restaurant_id, branch_id, received_at DESC);

CREATE INDEX IF NOT EXISTS payments_restaurant_status_idx
  ON public.payments (restaurant_id, payment_status, received_at DESC);

-- 3. Immutable Payment Transactions Ledger
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  branch_id uuid NOT NULL,
  payment_id uuid NOT NULL,
  order_id uuid NOT NULL,
  transaction_type text NOT NULL CHECK (transaction_type IN ('collection', 'cash_refund')),
  amount numeric(10, 2) NOT NULL CHECK (amount >= 0),
  amount_received numeric(10, 2) CHECK (amount_received IS NULL OR amount_received >= 0),
  change_amount numeric(10, 2) CHECK (change_amount IS NULL OR change_amount >= 0),
  payment_method text NOT NULL CHECK (payment_method IN ('cash_at_table', 'cash_at_counter')),
  performed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reason text CHECK (reason IS NULL OR char_length(reason) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_transactions_payment_tenant_fkey
    FOREIGN KEY (restaurant_id, payment_id)
    REFERENCES public.payments(restaurant_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT payment_transactions_order_tenant_fkey
    FOREIGN KEY (restaurant_id, order_id)
    REFERENCES public.orders(restaurant_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS payment_transactions_payment_idx
  ON public.payment_transactions (restaurant_id, payment_id, created_at DESC);

DROP TRIGGER IF EXISTS payments_updated_at ON public.payments;
CREATE TRIGGER payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Atomic Cash Payment Collection RPC (with row lock & idempotency)
CREATE OR REPLACE FUNCTION public.collect_cash_payment(
  p_restaurant_id uuid,
  p_order_id uuid,
  p_actor_id uuid,
  p_idempotency_key text,
  p_receipt_number text,
  p_payment_method text,
  p_amount_received numeric
)
RETURNS TABLE(
  payment_id uuid,
  deduplicated boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing_payment_id uuid;
  v_order public.orders%ROWTYPE;
  v_payment_id uuid;
  v_change numeric(10, 2);
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_restaurant_id::text || ':pay:' || p_idempotency_key));

  SELECT id INTO v_existing_payment_id
  FROM public.payments
  WHERE restaurant_id = p_restaurant_id
    AND idempotency_key = p_idempotency_key;

  IF v_existing_payment_id IS NOT NULL THEN
    RETURN QUERY SELECT v_existing_payment_id, true;
    RETURN;
  END IF;

  SELECT *
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
    AND restaurant_id = p_restaurant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_order.status = 'cancelled' THEN
    RAISE EXCEPTION 'ORDER_CANCELLED' USING ERRCODE = '22023';
  END IF;

  IF v_order.payment_status <> 'pending' THEN
    RAISE EXCEPTION 'ORDER_ALREADY_PAID' USING ERRCODE = '23505';
  END IF;

  IF p_amount_received < v_order.total_amount THEN
    RAISE EXCEPTION 'INSUFFICIENT_CASH' USING ERRCODE = '22023';
  END IF;

  v_change := ROUND(p_amount_received - v_order.total_amount, 2);

  INSERT INTO public.payments (
    restaurant_id,
    branch_id,
    order_id,
    receipt_number,
    idempotency_key,
    payment_method,
    amount,
    amount_received,
    change_amount,
    payment_status,
    received_by
  )
  VALUES (
    v_order.restaurant_id,
    v_order.branch_id,
    v_order.id,
    p_receipt_number,
    p_idempotency_key,
    p_payment_method,
    v_order.total_amount,
    ROUND(p_amount_received, 2),
    v_change,
    'paid',
    p_actor_id
  )
  RETURNING id INTO v_payment_id;

  INSERT INTO public.payment_transactions (
    restaurant_id,
    branch_id,
    payment_id,
    order_id,
    transaction_type,
    amount,
    amount_received,
    change_amount,
    payment_method,
    performed_by
  )
  VALUES (
    v_order.restaurant_id,
    v_order.branch_id,
    v_payment_id,
    v_order.id,
    'collection',
    v_order.total_amount,
    ROUND(p_amount_received, 2),
    v_change,
    p_payment_method,
    p_actor_id
  );

  UPDATE public.orders
  SET payment_status = 'paid',
      payment_method = p_payment_method,
      updated_at = now()
  WHERE id = v_order.id
    AND restaurant_id = p_restaurant_id;

  RETURN QUERY SELECT v_payment_id, false;
END;
$$;

-- 5. Atomic Cash Refund / Reversal RPC
CREATE OR REPLACE FUNCTION public.refund_cash_payment(
  p_restaurant_id uuid,
  p_payment_id uuid,
  p_actor_id uuid,
  p_refund_amount numeric,
  p_reason text
)
RETURNS TABLE(
  payment_id uuid,
  new_payment_status text,
  total_refunded numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_payment public.payments%ROWTYPE;
  v_new_refunded numeric(10, 2);
  v_new_status text;
BEGIN
  SELECT *
  INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id
    AND restaurant_id = p_restaurant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PAYMENT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF p_refund_amount <= 0 OR (v_payment.refunded_amount + p_refund_amount) > v_payment.amount THEN
    RAISE EXCEPTION 'INVALID_REFUND_AMOUNT' USING ERRCODE = '22023';
  END IF;

  v_new_refunded := ROUND(v_payment.refunded_amount + p_refund_amount, 2);
  v_new_status := CASE WHEN v_new_refunded >= v_payment.amount THEN 'refunded' ELSE 'partially_refunded' END;

  UPDATE public.payments
  SET refunded_amount = v_new_refunded,
      payment_status = v_new_status,
      refunded_by = p_actor_id,
      refunded_at = now(),
      refund_reason = btrim(p_reason),
      updated_at = now()
  WHERE id = v_payment.id
    AND restaurant_id = p_restaurant_id;

  UPDATE public.orders
  SET payment_status = v_new_status,
      updated_at = now()
  WHERE id = v_payment.order_id
    AND restaurant_id = p_restaurant_id;

  INSERT INTO public.payment_transactions (
    restaurant_id,
    branch_id,
    payment_id,
    order_id,
    transaction_type,
    amount,
    payment_method,
    performed_by,
    reason
  )
  VALUES (
    v_payment.restaurant_id,
    v_payment.branch_id,
    v_payment.id,
    v_payment.order_id,
    'cash_refund',
    ROUND(p_refund_amount, 2),
    v_payment.payment_method,
    p_actor_id,
    btrim(p_reason)
  );

  RETURN QUERY SELECT v_payment.id, v_new_status, v_new_refunded;
END;
$$;

-- 6. RLS & Privilege Boundaries
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS payments_select_tenant ON public.payments;
CREATE POLICY payments_select_tenant ON public.payments
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff']))
  );

DROP POLICY IF EXISTS payment_transactions_select_tenant ON public.payment_transactions;
CREATE POLICY payment_transactions_select_tenant ON public.payment_transactions
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff']))
  );

REVOKE ALL ON public.payments, public.payment_transactions FROM anon, authenticated;
GRANT SELECT ON public.payments, public.payment_transactions TO authenticated;
GRANT ALL ON public.payments, public.payment_transactions TO service_role;

REVOKE EXECUTE ON FUNCTION public.collect_cash_payment(uuid, uuid, uuid, text, text, text, numeric)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.collect_cash_payment(uuid, uuid, uuid, text, text, text, numeric)
  TO service_role;

REVOKE EXECUTE ON FUNCTION public.refund_cash_payment(uuid, uuid, uuid, numeric, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_cash_payment(uuid, uuid, uuid, numeric, text)
  TO service_role;
