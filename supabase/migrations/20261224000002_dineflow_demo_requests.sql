-- Sequential Migration 00011: DineFlow Public Marketing Demo Requests

CREATE TABLE IF NOT EXISTS public.demo_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_name text NOT NULL CHECK (char_length(btrim(restaurant_name)) BETWEEN 2 AND 160),
  owner_name text NOT NULL CHECK (char_length(btrim(owner_name)) BETWEEN 2 AND 120),
  email text NOT NULL CHECK (char_length(btrim(email)) BETWEEN 5 AND 180),
  phone text NOT NULL CHECK (char_length(btrim(phone)) BETWEEN 7 AND 40),
  city text NOT NULL CHECK (char_length(btrim(city)) BETWEEN 2 AND 100),
  branch_count integer NOT NULL DEFAULT 1 CHECK (branch_count BETWEEN 1 AND 500),
  message text CHECK (message IS NULL OR char_length(message) <= 1500),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'scheduled', 'archived')),
  source text NOT NULL DEFAULT 'marketing_website',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS demo_requests_created_at_idx
  ON public.demo_requests (created_at DESC);

ALTER TABLE public.demo_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Platform admins can view demo requests" ON public.demo_requests;
CREATE POLICY "Platform admins can view demo requests"
  ON public.demo_requests FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa
      WHERE pa.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Platform admins can update demo requests" ON public.demo_requests;
CREATE POLICY "Platform admins can update demo requests"
  ON public.demo_requests FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa
      WHERE pa.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa
      WHERE pa.user_id = auth.uid()
    )
  );
