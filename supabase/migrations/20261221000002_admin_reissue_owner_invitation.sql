-- Sequential Migration 00002: Admin Owner Invitation Re-issue & Status Audit Metadata Enhancement

CREATE OR REPLACE FUNCTION public.admin_create_owner_invitation(
  p_actor_id uuid,
  p_restaurant_id uuid,
  p_email text,
  p_token_hash text,
  p_expires_at timestamptz
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = p_actor_id) THEN
    RAISE EXCEPTION 'Platform admin required' USING ERRCODE = '42501';
  END IF;

  IF p_expires_at <= now() THEN
    RAISE EXCEPTION 'Invitation expiry must be in the future';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.restaurants WHERE id = p_restaurant_id) THEN
    RAISE EXCEPTION 'Restaurant not found';
  END IF;

  INSERT INTO public.restaurant_invitations (restaurant_id, email, role, token_hash, expires_at, created_by)
    VALUES (p_restaurant_id, lower(btrim(p_email)), 'owner', p_token_hash, p_expires_at, p_actor_id)
    RETURNING id INTO v_id;

  INSERT INTO public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (p_restaurant_id, p_actor_id, 'invitation.created', 'invitation', v_id, jsonb_build_object('role', 'owner', 'email', lower(btrim(p_email))));

  RETURN v_id;
END
$$;

REVOKE EXECUTE ON FUNCTION public.admin_create_owner_invitation(uuid,uuid,text,text,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_owner_invitation(uuid,uuid,text,text,timestamptz) TO service_role;
