-- Sequential Migration 00003: DineFlow Phase 2 — Branch Tables, Secure QR Tokens, Guest Sessions, GPS Verification & Risk-Based Staff Approval

-- 1. Branch Tables
CREATE TABLE IF NOT EXISTS public.restaurant_tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL,
  table_number text NOT NULL CHECK (char_length(btrim(table_number)) BETWEEN 1 AND 32),
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 120),
  capacity integer NOT NULL DEFAULT 4 CHECK (capacity BETWEEN 1 AND 100),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT restaurant_tables_branch_tenant_fkey
    FOREIGN KEY (restaurant_id, branch_id)
    REFERENCES public.branches(restaurant_id, id)
    ON DELETE CASCADE,
  UNIQUE (restaurant_id, id),
  UNIQUE (restaurant_id, branch_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS restaurant_tables_branch_number_uniq
  ON public.restaurant_tables (branch_id, lower(btrim(table_number)));

CREATE INDEX IF NOT EXISTS restaurant_tables_restaurant_branch_idx
  ON public.restaurant_tables (restaurant_id, branch_id, status, created_at DESC);

-- 2. Cryptographically Secure QR Tokens (only SHA-256 hash stored)
CREATE TABLE IF NOT EXISTS public.qr_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  table_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  expires_at timestamptz,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT qr_tokens_table_tenant_fkey
    FOREIGN KEY (restaurant_id, branch_id, table_id)
    REFERENCES public.restaurant_tables(restaurant_id, branch_id, id)
    ON DELETE CASCADE,
  CONSTRAINT qr_tokens_expiry_after_created
    CHECK (expires_at IS NULL OR expires_at > created_at),
  UNIQUE (restaurant_id, branch_id, table_id, id)
);

-- Strictly prevent duplicate active QR tokens for the same table
CREATE UNIQUE INDEX IF NOT EXISTS qr_tokens_one_active_per_table_uniq
  ON public.qr_tokens (table_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS qr_tokens_restaurant_branch_idx
  ON public.qr_tokens (restaurant_id, branch_id, table_id, created_at DESC);

-- 3. Guest Customer Sessions (only SHA-256 session_token_hash stored)
CREATE TABLE IF NOT EXISTS public.customer_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  table_id uuid NOT NULL,
  qr_token_id uuid NOT NULL,
  session_token_hash text NOT NULL UNIQUE CHECK (session_token_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification', 'active', 'pending_staff_approval', 'rejected', 'expired', 'revoked')),
  verification_status text NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'verified', 'failed', 'staff_approved', 'staff_rejected')),
  risk_score integer NOT NULL DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100),
  risk_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  client_fingerprint_hash text,
  ip_hash text,
  user_agent text,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  rejected_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  rejected_at timestamptz,
  decision_note text CHECK (decision_note IS NULL OR char_length(decision_note) <= 500),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customer_sessions_table_tenant_fkey
    FOREIGN KEY (restaurant_id, branch_id, table_id)
    REFERENCES public.restaurant_tables(restaurant_id, branch_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT customer_sessions_qr_tenant_fkey
    FOREIGN KEY (restaurant_id, branch_id, table_id, qr_token_id)
    REFERENCES public.qr_tokens(restaurant_id, branch_id, table_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT customer_sessions_expiry_after_created
    CHECK (expires_at > created_at),
  UNIQUE (restaurant_id, branch_id, id)
);

CREATE INDEX IF NOT EXISTS customer_sessions_restaurant_status_idx
  ON public.customer_sessions (restaurant_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS customer_sessions_table_status_idx
  ON public.customer_sessions (table_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS customer_sessions_ip_recent_idx
  ON public.customer_sessions (ip_hash, created_at DESC)
  WHERE ip_hash IS NOT NULL;

-- 4. GPS & Session Verification Attempts
CREATE TABLE IF NOT EXISTS public.session_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  session_id uuid NOT NULL,
  attempt_number integer NOT NULL DEFAULT 1 CHECK (attempt_number >= 1),
  latitude double precision CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  longitude double precision CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  accuracy_m double precision CHECK (accuracy_m IS NULL OR accuracy_m >= 0),
  distance_m double precision CHECK (distance_m IS NULL OR distance_m >= 0),
  geofence_radius_m integer NOT NULL CHECK (geofence_radius_m BETWEEN 1 AND 5000),
  gps_status text NOT NULL
    CHECK (gps_status IN ('ok', 'permission_denied', 'position_unavailable', 'timeout', 'poor_accuracy', 'outside_geofence')),
  result text NOT NULL
    CHECK (result IN ('verified', 'pending_staff_approval', 'failed')),
  risk_score integer NOT NULL DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100),
  risk_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_verifications_session_tenant_fkey
    FOREIGN KEY (restaurant_id, branch_id, session_id)
    REFERENCES public.customer_sessions(restaurant_id, branch_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS session_verifications_session_created_idx
  ON public.session_verifications (session_id, created_at DESC);

CREATE INDEX IF NOT EXISTS session_verifications_restaurant_created_idx
  ON public.session_verifications (restaurant_id, created_at DESC);

-- 5. Security Events (abuse detection, invalid QR scans, rate limit triggers, spoofing anomalies)
CREATE TABLE IF NOT EXISTS public.security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE SET NULL,
  branch_id uuid,
  table_id uuid,
  session_id uuid,
  event_type text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  ip_hash text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS security_events_restaurant_created_idx
  ON public.security_events (restaurant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS security_events_ip_type_created_idx
  ON public.security_events (ip_hash, event_type, created_at DESC)
  WHERE ip_hash IS NOT NULL;

-- 6. Table Session Lifecycle Events
CREATE TABLE IF NOT EXISTS public.table_session_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  table_id uuid NOT NULL,
  session_id uuid,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT table_session_events_table_tenant_fkey
    FOREIGN KEY (restaurant_id, branch_id, table_id)
    REFERENCES public.restaurant_tables(restaurant_id, branch_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS table_session_events_table_created_idx
  ON public.table_session_events (table_id, created_at DESC);

CREATE INDEX IF NOT EXISTS table_session_events_restaurant_created_idx
  ON public.table_session_events (restaurant_id, created_at DESC);

-- Triggers
DROP TRIGGER IF EXISTS restaurant_tables_updated_at ON public.restaurant_tables;
CREATE TRIGGER restaurant_tables_updated_at
  BEFORE UPDATE ON public.restaurant_tables
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.audit_table_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_table public.restaurant_tables%ROWTYPE;
  v_action text;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  v_table := COALESCE(NEW, OLD);
  v_action := CASE
    WHEN TG_OP = 'INSERT' THEN 'table.created'
    WHEN TG_OP = 'UPDATE' THEN 'table.updated'
    ELSE 'table.deleted'
  END;
  INSERT INTO public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (
      v_table.restaurant_id,
      (SELECT auth.uid()),
      v_action,
      'table',
      v_table.id,
      jsonb_build_object(
        'branch_id', v_table.branch_id,
        'table_number', v_table.table_number,
        'display_name', v_table.display_name,
        'status', v_table.status
      )
    );
  RETURN COALESCE(NEW, OLD);
END
$$;

DROP TRIGGER IF EXISTS restaurant_tables_audit ON public.restaurant_tables;
CREATE TRIGGER restaurant_tables_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.restaurant_tables
  FOR EACH ROW EXECUTE FUNCTION public.audit_table_change();

-- Atomic RPC: Generate or Regenerate Table QR Token (revokes previous active token + inserts new + logs audit)
CREATE OR REPLACE FUNCTION public.regenerate_table_qr_token(
  p_actor_id uuid,
  p_table_id uuid,
  p_token_hash text,
  p_expires_at timestamptz DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_table public.restaurant_tables%ROWTYPE;
  v_restaurant_status text;
  v_revoked_count integer := 0;
  v_new_qr_id uuid;
BEGIN
  SELECT t.* INTO v_table
  FROM public.restaurant_tables t
  WHERE t.id = p_table_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Table not found';
  END IF;

  SELECT status INTO v_restaurant_status
  FROM public.restaurants
  WHERE id = v_table.restaurant_id;

  IF NOT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = p_actor_id) THEN
    IF v_restaurant_status <> 'active' THEN
      RAISE EXCEPTION 'Restaurant is not active' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.restaurant_members
      WHERE restaurant_id = v_table.restaurant_id
        AND user_id = p_actor_id
        AND role IN ('owner', 'manager')
        AND status = 'active'
    ) THEN
      RAISE EXCEPTION 'Not authorized to manage QR codes for this table' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF p_expires_at IS NOT NULL AND p_expires_at <= now() THEN
    RAISE EXCEPTION 'QR expiry must be in the future';
  END IF;

  UPDATE public.qr_tokens
    SET status = 'revoked', revoked_at = now(), revoked_by = p_actor_id
    WHERE table_id = p_table_id AND status = 'active';
  GET DIAGNOSTICS v_revoked_count = ROW_COUNT;

  INSERT INTO public.qr_tokens (
    restaurant_id, branch_id, table_id, token_hash, status, expires_at, created_by
  )
  VALUES (
    v_table.restaurant_id, v_table.branch_id, v_table.id, p_token_hash, 'active', p_expires_at, p_actor_id
  )
  RETURNING id INTO v_new_qr_id;

  INSERT INTO public.table_session_events (
    restaurant_id, branch_id, table_id, actor_id, event_type, metadata
  )
  VALUES (
    v_table.restaurant_id,
    v_table.branch_id,
    v_table.id,
    p_actor_id,
    CASE WHEN v_revoked_count > 0 THEN 'qr.regenerated' ELSE 'qr.generated' END,
    jsonb_build_object('qr_token_id', v_new_qr_id, 'revoked_previous_count', v_revoked_count)
  );

  INSERT INTO public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_table.restaurant_id,
    p_actor_id,
    CASE WHEN v_revoked_count > 0 THEN 'qr_token.regenerated' ELSE 'qr_token.generated' END,
    'qr_token',
    v_new_qr_id,
    jsonb_build_object('table_id', v_table.id, 'branch_id', v_table.branch_id, 'revoked_previous', v_revoked_count > 0)
  );

  RETURN jsonb_build_object(
    'qr_token_id', v_new_qr_id,
    'table_id', v_table.id,
    'branch_id', v_table.branch_id,
    'restaurant_id', v_table.restaurant_id,
    'revoked_previous_count', v_revoked_count
  );
END
$$;

-- Atomic RPC: Staff Approve or Reject Suspicious Customer Session
CREATE OR REPLACE FUNCTION public.staff_decide_customer_session(
  p_actor_id uuid,
  p_session_id uuid,
  p_decision text,
  p_note text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_session public.customer_sessions%ROWTYPE;
  v_restaurant_status text;
  v_new_status text;
  v_new_verification text;
  v_action text;
BEGIN
  IF p_decision NOT IN ('approve', 'reject', 'revoke') THEN
    RAISE EXCEPTION 'Invalid session decision';
  END IF;

  SELECT * INTO v_session
  FROM public.customer_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer session not found';
  END IF;

  SELECT status INTO v_restaurant_status
  FROM public.restaurants
  WHERE id = v_session.restaurant_id;

  IF NOT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = p_actor_id) THEN
    IF v_restaurant_status <> 'active' THEN
      RAISE EXCEPTION 'Restaurant is not active' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.restaurant_members
      WHERE restaurant_id = v_session.restaurant_id
        AND user_id = p_actor_id
        AND role IN ('owner', 'manager', 'staff')
        AND status = 'active'
    ) THEN
      RAISE EXCEPTION 'Not authorized to manage guest sessions for this restaurant' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF v_session.expires_at <= now() AND v_session.status IN ('pending_verification', 'pending_staff_approval', 'active') THEN
    UPDATE public.customer_sessions SET status = 'expired', last_activity_at = now() WHERE id = v_session.id;
    RAISE EXCEPTION 'Session has already expired';
  END IF;

  IF p_decision = 'approve' THEN
    IF v_session.status <> 'pending_staff_approval' THEN
      RAISE EXCEPTION 'Only sessions awaiting staff approval can be approved';
    END IF;
    v_new_status := 'active';
    v_new_verification := 'staff_approved';
    v_action := 'session.staff_approved';
    UPDATE public.customer_sessions
      SET status = v_new_status,
          verification_status = v_new_verification,
          approved_by = p_actor_id,
          approved_at = now(),
          decision_note = NULLIF(btrim(p_note), ''),
          last_activity_at = now()
      WHERE id = v_session.id;
  ELSIF p_decision = 'reject' THEN
    IF v_session.status NOT IN ('pending_staff_approval', 'pending_verification') THEN
      RAISE EXCEPTION 'Only pending sessions can be rejected';
    END IF;
    v_new_status := 'rejected';
    v_new_verification := 'staff_rejected';
    v_action := 'session.staff_rejected';
    UPDATE public.customer_sessions
      SET status = v_new_status,
          verification_status = v_new_verification,
          rejected_by = p_actor_id,
          rejected_at = now(),
          decision_note = NULLIF(btrim(p_note), ''),
          last_activity_at = now()
      WHERE id = v_session.id;
  ELSE
    IF v_session.status IN ('revoked', 'expired', 'rejected') THEN
      RAISE EXCEPTION 'Session is already terminated';
    END IF;
    v_new_status := 'revoked';
    v_new_verification := v_session.verification_status;
    v_action := 'session.revoked';
    UPDATE public.customer_sessions
      SET status = v_new_status,
          rejected_by = p_actor_id,
          rejected_at = now(),
          decision_note = NULLIF(btrim(p_note), ''),
          last_activity_at = now()
      WHERE id = v_session.id;
  END IF;

  INSERT INTO public.table_session_events (
    restaurant_id, branch_id, table_id, session_id, actor_id, event_type, metadata
  )
  VALUES (
    v_session.restaurant_id,
    v_session.branch_id,
    v_session.table_id,
    v_session.id,
    p_actor_id,
    v_action,
    jsonb_build_object('decision', p_decision, 'note', NULLIF(btrim(p_note), ''))
  );

  INSERT INTO public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_session.restaurant_id,
    p_actor_id,
    v_action,
    'customer_session',
    v_session.id,
    jsonb_build_object(
      'branch_id', v_session.branch_id,
      'table_id', v_session.table_id,
      'decision', p_decision,
      'note', NULLIF(btrim(p_note), '')
    )
  );

  RETURN jsonb_build_object(
    'session_id', v_session.id,
    'status', v_new_status,
    'verification_status', v_new_verification
  );
END
$$;

-- Enable Row Level Security on all Phase 2 tables
ALTER TABLE public.restaurant_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.table_session_events ENABLE ROW LEVEL SECURITY;

-- RLS Policies (do not modify Phase 1 policies; strictly tenant-scoped)
DROP POLICY IF EXISTS restaurant_tables_select_tenant_or_admin ON public.restaurant_tables;
CREATE POLICY restaurant_tables_select_tenant_or_admin ON public.restaurant_tables
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff']))
  );

DROP POLICY IF EXISTS restaurant_tables_insert_owner_manager ON public.restaurant_tables;
CREATE POLICY restaurant_tables_insert_owner_manager ON public.restaurant_tables
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])));

DROP POLICY IF EXISTS restaurant_tables_update_owner_manager ON public.restaurant_tables;
CREATE POLICY restaurant_tables_update_owner_manager ON public.restaurant_tables
  FOR UPDATE TO authenticated
  USING ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])))
  WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])));

DROP POLICY IF EXISTS qr_tokens_select_tenant_or_admin ON public.qr_tokens;
CREATE POLICY qr_tokens_select_tenant_or_admin ON public.qr_tokens
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager']))
  );

DROP POLICY IF EXISTS customer_sessions_select_tenant_or_admin ON public.customer_sessions;
CREATE POLICY customer_sessions_select_tenant_or_admin ON public.customer_sessions
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff']))
  );

DROP POLICY IF EXISTS session_verifications_select_tenant_or_admin ON public.session_verifications;
CREATE POLICY session_verifications_select_tenant_or_admin ON public.session_verifications
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff']))
  );

DROP POLICY IF EXISTS security_events_select_tenant_or_admin ON public.security_events;
CREATE POLICY security_events_select_tenant_or_admin ON public.security_events
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (restaurant_id IS NOT NULL AND (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])))
  );

DROP POLICY IF EXISTS table_session_events_select_tenant_or_admin ON public.table_session_events;
CREATE POLICY table_session_events_select_tenant_or_admin ON public.table_session_events
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager', 'staff']))
  );

-- Explicit Privilege Boundaries (zero anon access; token hashes hidden even from authenticated)
REVOKE ALL ON public.restaurant_tables, public.qr_tokens, public.customer_sessions,
  public.session_verifications, public.security_events, public.table_session_events
  FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON public.restaurant_tables TO authenticated;

GRANT SELECT (id, restaurant_id, branch_id, table_id, status, expires_at, created_by, created_at, revoked_at, revoked_by)
  ON public.qr_tokens TO authenticated;

GRANT SELECT (
  id, restaurant_id, branch_id, table_id, qr_token_id, status, verification_status,
  risk_score, risk_reasons, approved_by, approved_at, rejected_by, rejected_at,
  decision_note, expires_at, created_at, last_activity_at
) ON public.customer_sessions TO authenticated;

GRANT SELECT ON public.session_verifications, public.security_events, public.table_session_events TO authenticated;

GRANT ALL ON public.restaurant_tables, public.qr_tokens, public.customer_sessions,
  public.session_verifications, public.security_events, public.table_session_events
  TO service_role;

REVOKE EXECUTE ON FUNCTION public.audit_table_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.regenerate_table_qr_token(uuid, uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.regenerate_table_qr_token(uuid, uuid, text, timestamptz) TO service_role;
REVOKE EXECUTE ON FUNCTION public.staff_decide_customer_session(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_decide_customer_session(uuid, uuid, text, text) TO service_role;
