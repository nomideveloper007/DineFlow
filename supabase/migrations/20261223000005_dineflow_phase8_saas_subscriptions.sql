-- Sequential Migration 00009: DineFlow Phase 8 — SaaS Subscription Plans, Restaurant Subscriptions, Manual Payment Verification & Audit Logs

-- 1. Subscription Plans (centrally configured, no hardcoded prices)
CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 100),
  description text CHECK (description IS NULL OR char_length(description) <= 500),
  monthly_price_pkr numeric(10, 2) NOT NULL CHECK (monthly_price_pkr >= 0),
  yearly_price_pkr numeric(10, 2) NOT NULL CHECK (yearly_price_pkr >= 0),
  max_branches integer NOT NULL DEFAULT 1 CHECK (max_branches >= 1),
  max_tables integer NOT NULL DEFAULT 15 CHECK (max_tables >= 1),
  max_menu_items integer NOT NULL DEFAULT 60 CHECK (max_menu_items >= 1),
  max_staff integer NOT NULL DEFAULT 10 CHECK (max_staff >= 1),
  features jsonb NOT NULL DEFAULT '{}'::jsonb,
  trial_days integer NOT NULL DEFAULT 14 CHECK (trial_days >= 0),
  grace_period_days integer NOT NULL DEFAULT 7 CHECK (grace_period_days >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Seed initial proposed PKR plans
INSERT INTO public.subscription_plans (
  code, name, description, monthly_price_pkr, yearly_price_pkr,
  max_branches, max_tables, max_menu_items, max_staff, features, trial_days, grace_period_days
)
VALUES
  (
    'launch',
    'Launch',
    'Essential QR ordering and kitchen workflow for single-branch restaurants.',
    1499.00,
    14990.00,
    1, 15, 60, 8,
    '{"kitchen_display": true, "cash_payments": true, "analytics": false}'::jsonb,
    14, 7
  ),
  (
    'starter',
    'Starter',
    'Multi-branch dining, digital receipts, and sales analytics for growing brands.',
    2999.00,
    29990.00,
    3, 45, 200, 25,
    '{"kitchen_display": true, "cash_payments": true, "analytics": true}'::jsonb,
    14, 7
  ),
  (
    'growth',
    'Growth',
    'High-capacity multi-branch platform with full analytics and priority scale.',
    4999.00,
    49990.00,
    15, 250, 1000, 100,
    '{"kitchen_display": true, "cash_payments": true, "analytics": true}'::jsonb,
    14, 7
  )
ON CONFLICT (code) DO NOTHING;

-- 2. Restaurant Subscriptions
CREATE TABLE IF NOT EXISTS public.restaurant_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
  billing_cycle text NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly')),
  status text NOT NULL DEFAULT 'trialing'
    CHECK (status IN ('trialing', 'active', 'past_due', 'suspended', 'cancelled', 'expired')),
  trial_ends_at timestamptz,
  current_period_start timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz NOT NULL,
  grace_period_ends_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text CHECK (cancel_reason IS NULL OR char_length(cancel_reason) <= 500),
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id)
);

CREATE INDEX IF NOT EXISTS restaurant_subscriptions_status_idx
  ON public.restaurant_subscriptions (status, current_period_end);

-- 3. Manual SaaS Subscription Payments (separate from restaurant food-order payments)
CREATE TABLE IF NOT EXISTS public.subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL REFERENCES public.restaurant_subscriptions(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
  billing_cycle text NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly')),
  submitted_amount_pkr numeric(10, 2) NOT NULL CHECK (submitted_amount_pkr > 0),
  verified_amount_pkr numeric(10, 2) CHECK (verified_amount_pkr IS NULL OR verified_amount_pkr >= 0),
  payment_method text NOT NULL DEFAULT 'bank_transfer'
    CHECK (payment_method IN ('bank_transfer', 'cash_deposit', 'manual_invoice')),
  payment_reference text NOT NULL CHECK (char_length(btrim(payment_reference)) BETWEEN 2 AND 120),
  proof_note text CHECK (proof_note IS NULL OR char_length(proof_note) <= 500),
  status text NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification', 'approved', 'rejected')),
  submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  rejection_reason text CHECK (rejection_reason IS NULL OR char_length(rejection_reason) <= 500),
  idempotency_key text NOT NULL CHECK (char_length(btrim(idempotency_key)) BETWEEN 16 AND 128),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS subscription_payments_status_idx
  ON public.subscription_payments (status, submitted_at DESC);

CREATE INDEX IF NOT EXISTS subscription_payments_restaurant_idx
  ON public.subscription_payments (restaurant_id, submitted_at DESC);

-- Updated_at triggers
DROP TRIGGER IF EXISTS subscription_plans_updated_at ON public.subscription_plans;
CREATE TRIGGER subscription_plans_updated_at
  BEFORE UPDATE ON public.subscription_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS restaurant_subscriptions_updated_at ON public.restaurant_subscriptions;
CREATE TRIGGER restaurant_subscriptions_updated_at
  BEFORE UPDATE ON public.restaurant_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS subscription_payments_updated_at ON public.subscription_payments;
CREATE TRIGGER subscription_payments_updated_at
  BEFORE UPDATE ON public.subscription_payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Atomic Manual Subscription Payment Verification RPC
CREATE OR REPLACE FUNCTION public.review_subscription_payment(
  p_payment_id uuid,
  p_admin_id uuid,
  p_decision text,
  p_verified_amount numeric DEFAULT NULL,
  p_rejection_reason text DEFAULT NULL
)
RETURNS TABLE(
  payment_id uuid,
  new_status text,
  subscription_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_pay public.subscription_payments%ROWTYPE;
  v_sub public.restaurant_subscriptions%ROWTYPE;
  v_period_interval interval;
  v_base_start timestamptz;
BEGIN
  SELECT *
  INTO v_pay
  FROM public.subscription_payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SUBSCRIPTION_PAYMENT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_pay.status <> 'pending_verification' THEN
    RAISE EXCEPTION 'SUBSCRIPTION_PAYMENT_ALREADY_REVIEWED' USING ERRCODE = '23505';
  END IF;

  SELECT *
  INTO v_sub
  FROM public.restaurant_subscriptions
  WHERE id = v_pay.subscription_id
  FOR UPDATE;

  IF p_decision = 'approved' THEN
    IF p_verified_amount IS NULL OR p_verified_amount <= 0 THEN
      RAISE EXCEPTION 'INVALID_VERIFIED_AMOUNT' USING ERRCODE = '22023';
    END IF;

    v_period_interval := CASE WHEN v_pay.billing_cycle = 'yearly' THEN interval '1 year' ELSE interval '1 month' END;
    v_base_start := GREATEST(now(), v_sub.current_period_end);

    UPDATE public.subscription_payments
    SET status = 'approved',
        verified_amount_pkr = ROUND(p_verified_amount, 2),
        reviewed_by = p_admin_id,
        reviewed_at = now(),
        updated_at = now()
    WHERE id = v_pay.id;

    UPDATE public.restaurant_subscriptions
    SET plan_id = v_pay.plan_id,
        billing_cycle = v_pay.billing_cycle,
        status = 'active',
        current_period_start = now(),
        current_period_end = v_base_start + v_period_interval,
        grace_period_ends_at = NULL,
        cancelled_at = NULL,
        updated_at = now()
    WHERE id = v_sub.id;

    INSERT INTO public.audit_logs (
      restaurant_id, actor_id, action, entity_type, entity_id, metadata
    )
    VALUES (
      v_pay.restaurant_id,
      p_admin_id,
      'subscription.payment_approved',
      'subscription_payment',
      v_pay.id,
      jsonb_build_object(
        'verified_amount_pkr', ROUND(p_verified_amount, 2),
        'billing_cycle', v_pay.billing_cycle,
        'payment_reference', v_pay.payment_reference
      )
    );

    RETURN QUERY SELECT v_pay.id, 'approved'::text, v_sub.id;
  ELSIF p_decision = 'rejected' THEN
    IF p_rejection_reason IS NULL OR char_length(btrim(p_rejection_reason)) < 3 THEN
      RAISE EXCEPTION 'REJECTION_REASON_REQUIRED' USING ERRCODE = '22023';
    END IF;

    UPDATE public.subscription_payments
    SET status = 'rejected',
        rejection_reason = btrim(p_rejection_reason),
        reviewed_by = p_admin_id,
        reviewed_at = now(),
        updated_at = now()
    WHERE id = v_pay.id;

    INSERT INTO public.audit_logs (
      restaurant_id, actor_id, action, entity_type, entity_id, metadata
    )
    VALUES (
      v_pay.restaurant_id,
      p_admin_id,
      'subscription.payment_rejected',
      'subscription_payment',
      v_pay.id,
      jsonb_build_object(
        'rejection_reason', btrim(p_rejection_reason),
        'payment_reference', v_pay.payment_reference
      )
    );

    RETURN QUERY SELECT v_pay.id, 'rejected'::text, v_sub.id;
  ELSE
    RAISE EXCEPTION 'INVALID_DECISION' USING ERRCODE = '22023';
  END IF;
END;
$$;

-- 5. RLS & Privilege Boundaries
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS subscription_plans_select_auth ON public.subscription_plans;
CREATE POLICY subscription_plans_select_auth ON public.subscription_plans
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS restaurant_subscriptions_select_tenant ON public.restaurant_subscriptions;
CREATE POLICY restaurant_subscriptions_select_tenant ON public.restaurant_subscriptions
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager']))
  );

DROP POLICY IF EXISTS subscription_payments_select_tenant ON public.subscription_payments;
CREATE POLICY subscription_payments_select_tenant ON public.subscription_payments
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager']))
  );

REVOKE ALL ON public.subscription_plans, public.restaurant_subscriptions, public.subscription_payments
  FROM anon, authenticated;
GRANT SELECT ON public.subscription_plans, public.restaurant_subscriptions, public.subscription_payments
  TO authenticated;
GRANT ALL ON public.subscription_plans, public.restaurant_subscriptions, public.subscription_payments
  TO service_role;

REVOKE EXECUTE ON FUNCTION public.review_subscription_payment(uuid, uuid, text, numeric, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_subscription_payment(uuid, uuid, text, numeric, text)
  TO service_role;
