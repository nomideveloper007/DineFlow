-- Sequential Migration 00010: DineFlow — Staff Management, Table Assignment, Kitchen Invitations & RBAC

-- 1. Restaurant Staff Directory (maps to restaurant_members for RLS compatibility)
CREATE TABLE IF NOT EXISTS public.restaurant_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 160),
  email text NOT NULL,
  staff_role text NOT NULL CHECK (
    staff_role IN (
      'waiter',
      'floor_staff',
      'kitchen_staff',
      'kitchen_manager',
      'cashier',
      'restaurant_manager'
    )
  ),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  must_change_password boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, user_id),
  UNIQUE (restaurant_id, id)
);

CREATE INDEX IF NOT EXISTS restaurant_staff_restaurant_role_idx
  ON public.restaurant_staff (restaurant_id, staff_role, status);

CREATE INDEX IF NOT EXISTS restaurant_staff_user_idx
  ON public.restaurant_staff (user_id, status);

-- 2. Staff Branch Access
CREATE TABLE IF NOT EXISTS public.staff_branch_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_branch_access_staff_fkey
    FOREIGN KEY (restaurant_id, staff_id)
    REFERENCES public.restaurant_staff(restaurant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT staff_branch_access_branch_fkey
    FOREIGN KEY (restaurant_id, branch_id)
    REFERENCES public.branches(restaurant_id, id)
    ON DELETE CASCADE,
  UNIQUE (staff_id, branch_id)
);

CREATE INDEX IF NOT EXISTS staff_branch_access_branch_idx
  ON public.staff_branch_access (restaurant_id, branch_id);

-- 3. Staff Table Assignments (preserves assignment history)
CREATE TABLE IF NOT EXISTS public.staff_table_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL,
  staff_id uuid NOT NULL,
  table_id uuid NOT NULL,
  is_primary boolean NOT NULL DEFAULT true,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  unassigned_at timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unassigned')),
  CONSTRAINT staff_table_assignments_staff_fkey
    FOREIGN KEY (restaurant_id, staff_id)
    REFERENCES public.restaurant_staff(restaurant_id, id)
    ON DELETE CASCADE,
  CONSTRAINT staff_table_assignments_table_fkey
    FOREIGN KEY (restaurant_id, branch_id, table_id)
    REFERENCES public.restaurant_tables(restaurant_id, branch_id, id)
    ON DELETE CASCADE
);

-- At most one active primary waiter per table at any time
CREATE UNIQUE INDEX IF NOT EXISTS staff_table_assignments_one_primary_active_uniq
  ON public.staff_table_assignments (table_id)
  WHERE status = 'active' AND is_primary = true;

CREATE INDEX IF NOT EXISTS staff_table_assignments_staff_active_idx
  ON public.staff_table_assignments (restaurant_id, staff_id, status);

-- 4. Staff & Kitchen Invitations (SHA-256 token_hash only, single-use, branch-bound)
CREATE TABLE IF NOT EXISTS public.staff_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL,
  email text NOT NULL,
  staff_role text NOT NULL CHECK (
    staff_role IN (
      'waiter',
      'floor_staff',
      'kitchen_staff',
      'kitchen_manager',
      'cashier',
      'restaurant_manager'
    )
  ),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_invitations_branch_fkey
    FOREIGN KEY (restaurant_id, branch_id)
    REFERENCES public.branches(restaurant_id, id)
    ON DELETE CASCADE,
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS staff_invitations_restaurant_idx
  ON public.staff_invitations (restaurant_id, created_at DESC);

-- 5. Staff Activity Logs
CREATE TABLE IF NOT EXISTS public.staff_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid,
  staff_id uuid,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS staff_activity_logs_restaurant_idx
  ON public.staff_activity_logs (restaurant_id, created_at DESC);

-- Updated_at trigger
DROP TRIGGER IF EXISTS restaurant_staff_updated_at ON public.restaurant_staff;
CREATE TRIGGER restaurant_staff_updated_at
  BEFORE UPDATE ON public.restaurant_staff
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. RLS & Least-Privilege Boundaries
ALTER TABLE public.restaurant_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_branch_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_table_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS restaurant_staff_select_tenant ON public.restaurant_staff;
CREATE POLICY restaurant_staff_select_tenant ON public.restaurant_staff
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager']))
  );

DROP POLICY IF EXISTS staff_branch_access_select_tenant ON public.staff_branch_access;
CREATE POLICY staff_branch_access_select_tenant ON public.staff_branch_access
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurant_staff rs
      WHERE rs.id = staff_branch_access.staff_id
        AND rs.user_id = (SELECT auth.uid())
    )
    OR (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager']))
  );

DROP POLICY IF EXISTS staff_table_assignments_select_tenant ON public.staff_table_assignments;
CREATE POLICY staff_table_assignments_select_tenant ON public.staff_table_assignments
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurant_staff rs
      WHERE rs.id = staff_table_assignments.staff_id
        AND rs.user_id = (SELECT auth.uid())
    )
    OR (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager']))
  );

DROP POLICY IF EXISTS staff_invitations_select_owner_manager ON public.staff_invitations;
CREATE POLICY staff_invitations_select_owner_manager ON public.staff_invitations
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager']))
  );

DROP POLICY IF EXISTS staff_activity_logs_select_owner_manager ON public.staff_activity_logs;
CREATE POLICY staff_activity_logs_select_owner_manager ON public.staff_activity_logs
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (SELECT public.has_restaurant_role(restaurant_id, ARRAY['owner', 'manager']))
  );

REVOKE ALL ON public.restaurant_staff, public.staff_branch_access, public.staff_table_assignments,
  public.staff_invitations, public.staff_activity_logs
  FROM anon, authenticated;

GRANT SELECT ON public.restaurant_staff, public.staff_branch_access, public.staff_table_assignments,
  public.staff_invitations, public.staff_activity_logs
  TO authenticated;

GRANT ALL ON public.restaurant_staff, public.staff_branch_access, public.staff_table_assignments,
  public.staff_invitations, public.staff_activity_logs
  TO service_role;
