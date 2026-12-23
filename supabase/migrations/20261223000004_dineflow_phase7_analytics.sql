-- Sequential Migration 00008: DineFlow Phase 7 — Reports & Analytics Aggregation RPC & Indexes

-- 1. Analytics Query Performance Indexes
CREATE INDEX IF NOT EXISTS orders_restaurant_placed_status_idx
  ON public.orders (restaurant_id, placed_at DESC, branch_id, status, payment_status);

CREATE INDEX IF NOT EXISTS payments_restaurant_received_status_idx
  ON public.payments (restaurant_id, received_at DESC, branch_id, payment_status);

CREATE INDEX IF NOT EXISTS order_items_restaurant_menu_item_idx
  ON public.order_items (restaurant_id, menu_item_id);

-- 2. Server-Side Database Aggregation RPC (never downloads raw tables to browser)
CREATE OR REPLACE FUNCTION public.get_restaurant_analytics(
  p_restaurant_id uuid,
  p_branch_id uuid DEFAULT NULL,
  p_start_at timestamptz DEFAULT (now() - interval '7 days'),
  p_end_at timestamptz DEFAULT now(),
  p_prev_start_at timestamptz DEFAULT (now() - interval '14 days'),
  p_prev_end_at timestamptz DEFAULT (now() - interval '7 days'),
  p_timezone text DEFAULT 'UTC',
  p_granularity text DEFAULT 'day'
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_granularity text;
  v_tz text;
  v_current jsonb;
  v_previous jsonb;
  v_time_series jsonb;
  v_top_items jsonb;
  v_least_items jsonb;
  v_category_sales jsonb;
  v_peak_hours jsonb;
  v_orders_by_status jsonb;
  v_payment_methods jsonb;
  v_cash_by_staff jsonb;
  v_cancellations jsonb;
  v_refunds jsonb;
BEGIN
  v_granularity := CASE
    WHEN p_granularity IN ('day', 'week', 'month') THEN p_granularity
    ELSE 'day'
  END;

  v_tz := COALESCE(NULLIF(btrim(p_timezone), ''), 'UTC');

  -- Current Period KPIs
  SELECT jsonb_build_object(
    'total_sales', COALESCE((
      SELECT SUM(o.total_amount)
      FROM public.orders o
      WHERE o.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
        AND o.placed_at >= p_start_at AND o.placed_at < p_end_at
        AND o.status <> 'cancelled'
    ), 0),
    'total_orders', COALESCE((
      SELECT COUNT(*)
      FROM public.orders o
      WHERE o.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
        AND o.placed_at >= p_start_at AND o.placed_at < p_end_at
    ), 0),
    'non_cancelled_orders', COALESCE((
      SELECT COUNT(*)
      FROM public.orders o
      WHERE o.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
        AND o.placed_at >= p_start_at AND o.placed_at < p_end_at
        AND o.status <> 'cancelled'
    ), 0),
    'paid_payments_amount', COALESCE((
      SELECT SUM(p.amount)
      FROM public.payments p
      WHERE p.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR p.branch_id = p_branch_id)
        AND p.received_at >= p_start_at AND p.received_at < p_end_at
    ), 0),
    'paid_payments_count', COALESCE((
      SELECT COUNT(*)
      FROM public.payments p
      WHERE p.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR p.branch_id = p_branch_id)
        AND p.received_at >= p_start_at AND p.received_at < p_end_at
    ), 0),
    'pending_payments_amount', COALESCE((
      SELECT SUM(o.total_amount)
      FROM public.orders o
      WHERE o.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
        AND o.placed_at >= p_start_at AND o.placed_at < p_end_at
        AND o.status <> 'cancelled'
        AND o.payment_status = 'pending'
    ), 0),
    'pending_payments_count', COALESCE((
      SELECT COUNT(*)
      FROM public.orders o
      WHERE o.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
        AND o.placed_at >= p_start_at AND o.placed_at < p_end_at
        AND o.status <> 'cancelled'
        AND o.payment_status = 'pending'
    ), 0),
    'refunded_amount', COALESCE((
      SELECT SUM(pt.amount)
      FROM public.payment_transactions pt
      WHERE pt.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR pt.branch_id = p_branch_id)
        AND pt.transaction_type = 'cash_refund'
        AND pt.created_at >= p_start_at AND pt.created_at < p_end_at
    ), 0),
    'cancelled_orders', COALESCE((
      SELECT COUNT(*)
      FROM public.orders o
      WHERE o.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
        AND o.placed_at >= p_start_at AND o.placed_at < p_end_at
        AND o.status = 'cancelled'
    ), 0)
  ) INTO v_current;

  -- Previous Period KPIs
  SELECT jsonb_build_object(
    'total_sales', COALESCE((
      SELECT SUM(o.total_amount)
      FROM public.orders o
      WHERE o.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
        AND o.placed_at >= p_prev_start_at AND o.placed_at < p_prev_end_at
        AND o.status <> 'cancelled'
    ), 0),
    'total_orders', COALESCE((
      SELECT COUNT(*)
      FROM public.orders o
      WHERE o.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
        AND o.placed_at >= p_prev_start_at AND o.placed_at < p_prev_end_at
    ), 0),
    'non_cancelled_orders', COALESCE((
      SELECT COUNT(*)
      FROM public.orders o
      WHERE o.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
        AND o.placed_at >= p_prev_start_at AND o.placed_at < p_prev_end_at
        AND o.status <> 'cancelled'
    ), 0),
    'paid_payments_amount', COALESCE((
      SELECT SUM(p.amount)
      FROM public.payments p
      WHERE p.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR p.branch_id = p_branch_id)
        AND p.received_at >= p_prev_start_at AND p.received_at < p_prev_end_at
    ), 0),
    'refunded_amount', COALESCE((
      SELECT SUM(pt.amount)
      FROM public.payment_transactions pt
      WHERE pt.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR pt.branch_id = p_branch_id)
        AND pt.transaction_type = 'cash_refund'
        AND pt.created_at >= p_prev_start_at AND pt.created_at < p_prev_end_at
    ), 0),
    'cancelled_orders', COALESCE((
      SELECT COUNT(*)
      FROM public.orders o
      WHERE o.restaurant_id = p_restaurant_id
        AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
        AND o.placed_at >= p_prev_start_at AND o.placed_at < p_prev_end_at
        AND o.status = 'cancelled'
    ), 0)
  ) INTO v_previous;

  -- Time Series (Sales, Order Volume, Cash Collections)
  WITH order_buckets AS (
    SELECT
      to_char(date_trunc(v_granularity, o.placed_at AT TIME ZONE v_tz), 'YYYY-MM-DD') AS bucket,
      COALESCE(SUM(CASE WHEN o.status <> 'cancelled' THEN o.total_amount ELSE 0 END), 0) AS sales,
      COUNT(*) AS orders
    FROM public.orders o
    WHERE o.restaurant_id = p_restaurant_id
      AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
      AND o.placed_at >= p_start_at AND o.placed_at < p_end_at
    GROUP BY 1
  ),
  payment_buckets AS (
    SELECT
      to_char(date_trunc(v_granularity, p.received_at AT TIME ZONE v_tz), 'YYYY-MM-DD') AS bucket,
      COALESCE(SUM(p.amount), 0) AS collections
    FROM public.payments p
    WHERE p.restaurant_id = p_restaurant_id
      AND (p_branch_id IS NULL OR p.branch_id = p_branch_id)
      AND p.received_at >= p_start_at AND p.received_at < p_end_at
    GROUP BY 1
  ),
  all_buckets AS (
    SELECT bucket FROM order_buckets
    UNION
    SELECT bucket FROM payment_buckets
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'bucket', ab.bucket,
      'sales', COALESCE(ob.sales, 0),
      'orders', COALESCE(ob.orders, 0),
      'collections', COALESCE(pb.collections, 0)
    ) ORDER BY ab.bucket ASC
  ), '[]'::jsonb)
  INTO v_time_series
  FROM all_buckets ab
  LEFT JOIN order_buckets ob ON ob.bucket = ab.bucket
  LEFT JOIN payment_buckets pb ON pb.bucket = ab.bucket;

  -- Top Selling Items (historical snapshots)
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_top_items
  FROM (
    SELECT
      oi.menu_item_id,
      oi.item_name_snapshot AS item_name,
      SUM(oi.quantity)::integer AS quantity_sold,
      SUM(oi.line_total) AS revenue
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id AND o.restaurant_id = oi.restaurant_id
    WHERE oi.restaurant_id = p_restaurant_id
      AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
      AND o.placed_at >= p_start_at AND o.placed_at < p_end_at
      AND o.status <> 'cancelled'
    GROUP BY oi.menu_item_id, oi.item_name_snapshot
    ORDER BY quantity_sold DESC, revenue DESC
    LIMIT 10
  ) t;

  -- Least Selling Items (active items with lowest sales in period)
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_least_items
  FROM (
    SELECT
      mi.id AS menu_item_id,
      mi.name AS item_name,
      COALESCE(SUM(CASE WHEN o.id IS NOT NULL THEN oi.quantity ELSE 0 END), 0)::integer AS quantity_sold,
      COALESCE(SUM(CASE WHEN o.id IS NOT NULL THEN oi.line_total ELSE 0 END), 0) AS revenue
    FROM public.menu_items mi
    LEFT JOIN public.order_items oi
      ON oi.menu_item_id = mi.id AND oi.restaurant_id = mi.restaurant_id
    LEFT JOIN public.orders o
      ON o.id = oi.order_id
      AND o.restaurant_id = oi.restaurant_id
      AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
      AND o.placed_at >= p_start_at AND o.placed_at < p_end_at
      AND o.status <> 'cancelled'
    WHERE mi.restaurant_id = p_restaurant_id
      AND mi.archived_at IS NULL
    GROUP BY mi.id, mi.name
    ORDER BY quantity_sold ASC, revenue ASC, mi.name ASC
    LIMIT 10
  ) t;

  -- Category-wise Sales (using order_items snapshots)
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_category_sales
  FROM (
    SELECT
      mc.id AS category_id,
      mc.name AS category_name,
      SUM(oi.quantity)::integer AS quantity_sold,
      SUM(oi.line_total) AS revenue
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id AND o.restaurant_id = oi.restaurant_id
    JOIN public.menu_items mi ON mi.id = oi.menu_item_id AND mi.restaurant_id = oi.restaurant_id
    JOIN public.menu_categories mc ON mc.id = mi.category_id AND mc.restaurant_id = mi.restaurant_id
    WHERE oi.restaurant_id = p_restaurant_id
      AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
      AND o.placed_at >= p_start_at AND o.placed_at < p_end_at
      AND o.status <> 'cancelled'
    GROUP BY mc.id, mc.name
    ORDER BY revenue DESC
  ) t;

  -- Peak Ordering Hours
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_peak_hours
  FROM (
    SELECT
      EXTRACT(HOUR FROM (o.placed_at AT TIME ZONE v_tz))::integer AS hour,
      COUNT(*)::integer AS orders,
      COALESCE(SUM(CASE WHEN o.status <> 'cancelled' THEN o.total_amount ELSE 0 END), 0) AS sales
    FROM public.orders o
    WHERE o.restaurant_id = p_restaurant_id
      AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
      AND o.placed_at >= p_start_at AND o.placed_at < p_end_at
    GROUP BY 1
    ORDER BY 1 ASC
  ) t;

  -- Orders by Status
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_orders_by_status
  FROM (
    SELECT
      o.status,
      COUNT(*)::integer AS count,
      COALESCE(SUM(o.total_amount), 0) AS amount
    FROM public.orders o
    WHERE o.restaurant_id = p_restaurant_id
      AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
      AND o.placed_at >= p_start_at AND o.placed_at < p_end_at
    GROUP BY o.status
  ) t;

  -- Payment Method Breakdown
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_payment_methods
  FROM (
    SELECT
      p.payment_method,
      COUNT(*)::integer AS count,
      COALESCE(SUM(p.amount), 0) AS amount
    FROM public.payments p
    WHERE p.restaurant_id = p_restaurant_id
      AND (p_branch_id IS NULL OR p.branch_id = p_branch_id)
      AND p.received_at >= p_start_at AND p.received_at < p_end_at
    GROUP BY p.payment_method
  ) t;

  -- Cash Collected by Staff
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_cash_by_staff
  FROM (
    SELECT
      p.received_by AS staff_id,
      COALESCE(up.full_name, 'Staff Member') AS staff_name,
      COUNT(*)::integer AS collection_count,
      COALESCE(SUM(p.amount), 0) AS collected_amount,
      COALESCE(SUM(p.refunded_amount), 0) AS refunded_amount
    FROM public.payments p
    LEFT JOIN public.user_profiles up ON up.id = p.received_by
    WHERE p.restaurant_id = p_restaurant_id
      AND (p_branch_id IS NULL OR p.branch_id = p_branch_id)
      AND p.received_at >= p_start_at AND p.received_at < p_end_at
    GROUP BY p.received_by, up.full_name
    ORDER BY collected_amount DESC
  ) t;

  -- Recent Cancellations in Period
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_cancellations
  FROM (
    SELECT
      o.order_number,
      b.name AS branch_name,
      rt.table_number,
      o.total_amount,
      o.placed_at,
      (
        SELECT osh.reason
        FROM public.order_status_history osh
        WHERE osh.order_id = o.id AND osh.new_status = 'cancelled'
        ORDER BY osh.created_at DESC
        LIMIT 1
      ) AS reason
    FROM public.orders o
    JOIN public.branches b ON b.id = o.branch_id AND b.restaurant_id = o.restaurant_id
    JOIN public.restaurant_tables rt ON rt.id = o.table_id AND rt.restaurant_id = o.restaurant_id
    WHERE o.restaurant_id = p_restaurant_id
      AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
      AND o.placed_at >= p_start_at AND o.placed_at < p_end_at
      AND o.status = 'cancelled'
    ORDER BY o.placed_at DESC
    LIMIT 25
  ) t;

  -- Recent Refunds in Period
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_refunds
  FROM (
    SELECT
      p.receipt_number,
      o.order_number,
      pt.amount,
      pt.reason,
      COALESCE(up.full_name, 'Manager') AS performed_by_name,
      pt.created_at
    FROM public.payment_transactions pt
    JOIN public.payments p ON p.id = pt.payment_id AND p.restaurant_id = pt.restaurant_id
    JOIN public.orders o ON o.id = pt.order_id AND o.restaurant_id = pt.restaurant_id
    LEFT JOIN public.user_profiles up ON up.id = pt.performed_by
    WHERE pt.restaurant_id = p_restaurant_id
      AND (p_branch_id IS NULL OR pt.branch_id = p_branch_id)
      AND pt.transaction_type = 'cash_refund'
      AND pt.created_at >= p_start_at AND pt.created_at < p_end_at
    ORDER BY pt.created_at DESC
    LIMIT 25
  ) t;

  RETURN jsonb_build_object(
    'current', v_current,
    'previous', v_previous,
    'time_series', v_time_series,
    'top_items', v_top_items,
    'least_items', v_least_items,
    'category_sales', v_category_sales,
    'peak_hours', v_peak_hours,
    'orders_by_status', v_orders_by_status,
    'payment_methods', v_payment_methods,
    'cash_by_staff', v_cash_by_staff,
    'cancellations', v_cancellations,
    'refunds', v_refunds
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_restaurant_analytics(
  uuid, uuid, timestamptz, timestamptz, timestamptz, timestamptz, text, text
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_restaurant_analytics(
  uuid, uuid, timestamptz, timestamptz, timestamptz, timestamptz, text, text
) TO service_role;
