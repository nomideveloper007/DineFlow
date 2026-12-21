-- Sequential Migration 00001: DineFlow Phase 1 Multi-Tenant Foundation, RLS & Transactional RPCs

CREATE TABLE IF NOT EXISTS public.user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_profiles_full_name_length CHECK (char_length(full_name) <= 200),
  CONSTRAINT user_profiles_phone_length CHECK (phone IS NULL OR char_length(phone) <= 40)
);

CREATE TABLE IF NOT EXISTS public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.platform_admin_bootstrap (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  email text NOT NULL,
  consumed_at timestamptz,
  consumed_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT platform_admin_bootstrap_email_normalized CHECK (email = lower(btrim(email)))
);

CREATE TABLE IF NOT EXISTS public.restaurants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 160),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  email text NOT NULL,
  phone text,
  address text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'inactive')),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, slug)
);

CREATE TABLE IF NOT EXISTS public.restaurant_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'manager', 'staff', 'kitchen')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, user_id),
  UNIQUE (restaurant_id, id)
);

CREATE TABLE IF NOT EXISTS public.branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 160),
  address text,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  geofence_radius_m integer NOT NULL DEFAULT 100 CHECK (geofence_radius_m BETWEEN 1 AND 5000),
  timezone text NOT NULL DEFAULT 'UTC',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, id)
);

CREATE TABLE IF NOT EXISTS public.restaurant_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'manager', 'staff', 'kitchen')),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz NOT NULL,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  revoked_at timestamptz,
  UNIQUE (restaurant_id, id),
  CHECK (expires_at > created_at)
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE SET NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS restaurant_members_user_restaurant_idx ON public.restaurant_members (user_id, restaurant_id);
CREATE INDEX IF NOT EXISTS restaurant_members_restaurant_role_idx ON public.restaurant_members (restaurant_id, role, status);
CREATE INDEX IF NOT EXISTS branches_restaurant_created_idx ON public.branches (restaurant_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS restaurant_invitations_restaurant_created_idx ON public.restaurant_invitations (restaurant_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS restaurant_invitations_pending_email_idx ON public.restaurant_invitations (restaurant_id, lower(email), role) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS audit_logs_restaurant_created_idx ON public.audit_logs (restaurant_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS audit_logs_actor_created_idx ON public.audit_logs (actor_id, created_at DESC) WHERE actor_id IS NOT NULL;

ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_admin_bootstrap ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$ SELECT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = (SELECT auth.uid())) $$;

CREATE OR REPLACE FUNCTION public.has_restaurant_role(p_restaurant_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.restaurant_members rm
    JOIN public.restaurants r ON r.id = rm.restaurant_id
    WHERE rm.restaurant_id = p_restaurant_id
      AND rm.user_id = (SELECT auth.uid())
      AND rm.status = 'active'
      AND r.status = 'active'
      AND rm.role = ANY(p_roles)
  )
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION public.validate_branch_timezone()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = NEW.timezone) THEN
    RAISE EXCEPTION 'Invalid timezone';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, full_name, phone)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(btrim(NEW.raw_user_meta_data ->> 'full_name'), ''), COALESCE(split_part(COALESCE(NEW.email, ''), '@', 1), '')),
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'phone'), '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.claim_platform_admin_bootstrap()
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_email text;
  v_confirmed boolean;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  SELECT lower(email), email_confirmed_at IS NOT NULL INTO v_email, v_confirmed
  FROM auth.users WHERE id = v_user_id;
  IF NOT COALESCE(v_confirmed, false) THEN RAISE EXCEPTION 'Email must be verified'; END IF;
  UPDATE public.platform_admin_bootstrap
    SET consumed_at = now(), consumed_user_id = v_user_id
    WHERE id = 1 AND consumed_at IS NULL AND lower(email) = v_email;
  IF NOT FOUND THEN RAISE EXCEPTION 'No matching admin setup is available'; END IF;
  INSERT INTO public.platform_admins (user_id) VALUES (v_user_id) ON CONFLICT DO NOTHING;
  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_user_id, 'platform_admin.bootstrapped', 'platform_admin', v_user_id, '{}'::jsonb);
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.admin_create_restaurant(
  p_actor_id uuid, p_name text, p_slug text, p_email text, p_phone text, p_address text,
  p_branch_name text, p_branch_address text, p_latitude double precision, p_longitude double precision,
  p_geofence_radius_m integer, p_timezone text, p_owner_email text, p_token_hash text, p_expires_at timestamptz
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_restaurant_id uuid; v_branch_id uuid; v_invitation_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = p_actor_id) THEN
    RAISE EXCEPTION 'Platform admin required' USING ERRCODE = '42501';
  END IF;
  IF p_expires_at <= now() THEN RAISE EXCEPTION 'Invitation expiry must be in the future'; END IF;
  INSERT INTO public.restaurants (name, slug, email, phone, address, status, created_by)
    VALUES (btrim(p_name), lower(btrim(p_slug)), lower(btrim(p_email)), NULLIF(btrim(p_phone), ''), NULLIF(btrim(p_address), ''), 'active', p_actor_id)
    RETURNING id INTO v_restaurant_id;
  INSERT INTO public.branches (restaurant_id, name, address, latitude, longitude, geofence_radius_m, timezone)
    VALUES (v_restaurant_id, btrim(p_branch_name), NULLIF(btrim(p_branch_address), ''), p_latitude, p_longitude, p_geofence_radius_m, p_timezone)
    RETURNING id INTO v_branch_id;
  INSERT INTO public.restaurant_invitations (restaurant_id, email, role, token_hash, expires_at, created_by)
    VALUES (v_restaurant_id, lower(btrim(p_owner_email)), 'owner', p_token_hash, p_expires_at, p_actor_id)
    RETURNING id INTO v_invitation_id;
  INSERT INTO public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_restaurant_id, p_actor_id, 'restaurant.created', 'restaurant', v_restaurant_id,
      jsonb_build_object('initial_branch_id', v_branch_id, 'owner_invitation_id', v_invitation_id));
  RETURN jsonb_build_object('restaurant_id', v_restaurant_id, 'branch_id', v_branch_id, 'invitation_id', v_invitation_id);
END
$$;

CREATE OR REPLACE FUNCTION public.create_manager_invitation(
  p_actor_id uuid, p_restaurant_id uuid, p_email text, p_token_hash text, p_expires_at timestamptz
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.restaurant_members rm JOIN public.restaurants r ON r.id = rm.restaurant_id
    WHERE rm.restaurant_id = p_restaurant_id AND rm.user_id = p_actor_id AND rm.role = 'owner'
      AND rm.status = 'active' AND r.status = 'active'
  ) THEN RAISE EXCEPTION 'Active restaurant owner required' USING ERRCODE = '42501'; END IF;
  IF p_expires_at <= now() THEN RAISE EXCEPTION 'Invitation expiry must be in the future'; END IF;
  INSERT INTO public.restaurant_invitations (restaurant_id, email, role, token_hash, expires_at, created_by)
    VALUES (p_restaurant_id, lower(btrim(p_email)), 'manager', p_token_hash, p_expires_at, p_actor_id)
    RETURNING id INTO v_id;
  INSERT INTO public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (p_restaurant_id, p_actor_id, 'invitation.created', 'invitation', v_id, jsonb_build_object('role', 'manager'));
  RETURN v_id;
END
$$;

CREATE OR REPLACE FUNCTION public.revoke_restaurant_invitation(p_actor_id uuid, p_invitation_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_restaurant_id uuid;
BEGIN
  SELECT restaurant_id INTO v_restaurant_id FROM public.restaurant_invitations WHERE id = p_invitation_id AND status = 'pending' FOR UPDATE;
  IF v_restaurant_id IS NULL THEN RAISE EXCEPTION 'Invitation not found or no longer pending'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = p_actor_id)
     AND NOT EXISTS (SELECT 1 FROM public.restaurant_members WHERE restaurant_id = v_restaurant_id AND user_id = p_actor_id AND role = 'owner' AND status = 'active')
  THEN RAISE EXCEPTION 'Not authorized to revoke this invitation' USING ERRCODE = '42501'; END IF;
  UPDATE public.restaurant_invitations SET status = 'revoked', revoked_at = now() WHERE id = p_invitation_id AND status = 'pending';
  INSERT INTO public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_restaurant_id, p_actor_id, 'invitation.revoked', 'invitation', p_invitation_id, '{}'::jsonb);
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.accept_restaurant_invitation(p_token_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_user_id uuid := (SELECT auth.uid()); v_email text := lower(COALESCE((SELECT auth.jwt()) ->> 'email', ''));
  v_inv public.restaurant_invitations%ROWTYPE; v_rows integer;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  SELECT * INTO v_inv FROM public.restaurant_invitations WHERE token_hash = p_token_hash AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitation is invalid, revoked, or already used'; END IF;
  IF v_inv.expires_at <= now() THEN
    UPDATE public.restaurant_invitations SET status = 'expired' WHERE id = v_inv.id;
    RAISE EXCEPTION 'Invitation has expired';
  END IF;
  IF lower(v_inv.email) <> v_email THEN RAISE EXCEPTION 'Sign in with the invited email address' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.restaurants WHERE id = v_inv.restaurant_id AND status = 'active') THEN RAISE EXCEPTION 'Restaurant is not active'; END IF;
  INSERT INTO public.restaurant_members (restaurant_id, user_id, role, status)
    VALUES (v_inv.restaurant_id, v_user_id, v_inv.role, 'active') ON CONFLICT (restaurant_id, user_id) DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN RAISE EXCEPTION 'User is already a member of this restaurant'; END IF;
  UPDATE public.restaurant_invitations SET status = 'accepted', accepted_at = now() WHERE id = v_inv.id AND status = 'pending';
  INSERT INTO public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_inv.restaurant_id, v_user_id, 'invitation.accepted', 'invitation', v_inv.id, jsonb_build_object('role', v_inv.role));
  RETURN jsonb_build_object('restaurant_id', v_inv.restaurant_id, 'role', v_inv.role);
END
$$;

CREATE OR REPLACE FUNCTION public.admin_update_restaurant_status(p_actor_id uuid, p_restaurant_id uuid, p_status text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_old_status text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = p_actor_id) THEN RAISE EXCEPTION 'Platform admin required' USING ERRCODE = '42501'; END IF;
  IF p_status NOT IN ('pending', 'active', 'suspended', 'inactive') THEN RAISE EXCEPTION 'Invalid restaurant status'; END IF;
  UPDATE public.restaurants SET status = p_status, updated_at = now()
    WHERE id = p_restaurant_id RETURNING status INTO v_old_status;
  IF NOT FOUND THEN RAISE EXCEPTION 'Restaurant not found'; END IF;
  INSERT INTO public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (p_restaurant_id, p_actor_id, 'restaurant.status_updated', 'restaurant', p_restaurant_id, jsonb_build_object('status', v_old_status));
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.audit_branch_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_branch public.branches%ROWTYPE; v_action text;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;
  v_branch := COALESCE(NEW, OLD);
  v_action := CASE WHEN TG_OP = 'INSERT' THEN 'branch.created' WHEN TG_OP = 'UPDATE' THEN 'branch.updated' ELSE 'branch.deleted' END;
  INSERT INTO public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_branch.restaurant_id, (SELECT auth.uid()), v_action, 'branch', v_branch.id,
      jsonb_build_object('name', v_branch.name, 'status', v_branch.status));
  RETURN COALESCE(NEW, OLD);
END
$$;

DROP TRIGGER IF EXISTS user_profiles_updated_at ON public.user_profiles;
CREATE TRIGGER user_profiles_updated_at BEFORE UPDATE ON public.user_profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS restaurants_updated_at ON public.restaurants;
CREATE TRIGGER restaurants_updated_at BEFORE UPDATE ON public.restaurants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS branches_updated_at ON public.branches;
CREATE TRIGGER branches_updated_at BEFORE UPDATE ON public.branches FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS branches_timezone_valid ON public.branches;
CREATE TRIGGER branches_timezone_valid BEFORE INSERT OR UPDATE OF timezone ON public.branches FOR EACH ROW EXECUTE FUNCTION public.validate_branch_timezone();

DROP TRIGGER IF EXISTS branches_audit ON public.branches;
CREATE TRIGGER branches_audit AFTER INSERT OR UPDATE OR DELETE ON public.branches FOR EACH ROW EXECUTE FUNCTION public.audit_branch_change();

DROP TRIGGER IF EXISTS auth_user_profile_created ON auth.users;
CREATE TRIGGER auth_user_profile_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

DROP POLICY IF EXISTS user_profiles_select_self_or_admin ON public.user_profiles;
CREATE POLICY user_profiles_select_self_or_admin ON public.user_profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT public.is_platform_admin()));

DROP POLICY IF EXISTS user_profiles_update_self ON public.user_profiles;
CREATE POLICY user_profiles_update_self ON public.user_profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS platform_admins_select_admins ON public.platform_admins;
CREATE POLICY platform_admins_select_admins ON public.platform_admins FOR SELECT TO authenticated
  USING ((SELECT public.is_platform_admin()));

DROP POLICY IF EXISTS restaurants_select_tenant_or_admin ON public.restaurants;
CREATE POLICY restaurants_select_tenant_or_admin ON public.restaurants FOR SELECT TO authenticated
  USING ((SELECT public.is_platform_admin()) OR (SELECT public.has_restaurant_role(id, ARRAY['owner', 'manager'])));

DROP POLICY IF EXISTS restaurant_members_select_self_tenant_or_admin ON public.restaurant_members;
CREATE POLICY restaurant_members_select_self_tenant_or_admin ON public.restaurant_members FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_platform_admin()) OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])));

DROP POLICY IF EXISTS branches_select_tenant_or_admin ON public.branches;
CREATE POLICY branches_select_tenant_or_admin ON public.branches FOR SELECT TO authenticated
  USING ((SELECT public.is_platform_admin()) OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])));

DROP POLICY IF EXISTS branches_insert_owner_manager ON public.branches;
CREATE POLICY branches_insert_owner_manager ON public.branches FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])));

DROP POLICY IF EXISTS branches_update_owner_manager ON public.branches;
CREATE POLICY branches_update_owner_manager ON public.branches FOR UPDATE TO authenticated
  USING ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])))
  WITH CHECK ((SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])));

DROP POLICY IF EXISTS invitations_select_tenant_or_admin ON public.restaurant_invitations;
CREATE POLICY invitations_select_tenant_or_admin ON public.restaurant_invitations FOR SELECT TO authenticated
  USING ((SELECT public.is_platform_admin()) OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager'])));

DROP POLICY IF EXISTS audit_logs_select_tenant_or_admin ON public.audit_logs;
CREATE POLICY audit_logs_select_tenant_or_admin ON public.audit_logs FOR SELECT TO authenticated
  USING ((SELECT public.is_platform_admin()) OR (restaurant_id IS NOT NULL AND (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager']))));

REVOKE ALL ON public.user_profiles, public.platform_admins, public.platform_admin_bootstrap, public.restaurants,
  public.restaurant_members, public.branches, public.restaurant_invitations, public.audit_logs FROM anon, authenticated;
GRANT SELECT, UPDATE ON public.user_profiles TO authenticated;
GRANT SELECT ON public.platform_admins, public.restaurants, public.restaurant_members, public.branches, public.audit_logs TO authenticated;
GRANT SELECT (id, restaurant_id, email, role, status, expires_at, created_by, created_at, accepted_at, revoked_at)
  ON public.restaurant_invitations TO authenticated;
GRANT INSERT, UPDATE ON public.branches TO authenticated;
GRANT ALL ON public.user_profiles, public.platform_admins, public.platform_admin_bootstrap, public.restaurants,
  public.restaurant_members, public.branches, public.restaurant_invitations, public.audit_logs TO service_role;

REVOKE EXECUTE ON FUNCTION public.is_platform_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_restaurant_role(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_restaurant_role(uuid, text[]) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.claim_platform_admin_bootstrap() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_platform_admin_bootstrap() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_create_restaurant(uuid,text,text,text,text,text,text,text,double precision,double precision,integer,text,text,text,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_restaurant(uuid,text,text,text,text,text,text,text,double precision,double precision,integer,text,text,text,timestamptz) TO service_role;
REVOKE EXECUTE ON FUNCTION public.create_manager_invitation(uuid,uuid,text,text,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_manager_invitation(uuid,uuid,text,text,timestamptz) TO service_role;
REVOKE EXECUTE ON FUNCTION public.revoke_restaurant_invitation(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_restaurant_invitation(uuid,uuid) TO service_role;
REVOKE EXECUTE ON FUNCTION public.accept_restaurant_invitation(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_restaurant_invitation(text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_update_restaurant_status(uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_restaurant_status(uuid,uuid,text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.audit_branch_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.validate_branch_timezone() FROM PUBLIC, anon, authenticated;
