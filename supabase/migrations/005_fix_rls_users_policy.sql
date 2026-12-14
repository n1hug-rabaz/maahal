-- 005_fix_rls_users_policy.sql
-- RLS: allow each user to see only their own row
-- Same as DUTYX migration 01_create_rls_policies.sql

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Drop old/broad policies if they exist
DROP POLICY IF EXISTS "Users can view own profile" ON public.users;
DROP POLICY IF EXISTS "Users can update own profile" ON public.users;
DROP POLICY IF EXISTS "allow_read_profile" ON public.users;
DROP POLICY IF EXISTS "allow_read_users" ON public.users;
DROP POLICY IF EXISTS "allow_users_read" ON public.users;
DROP POLICY IF EXISTS "allow_users_insert" ON public.users;
DROP POLICY IF EXISTS "allow_users_update" ON public.users;
DROP POLICY IF EXISTS "allow_read" ON public.users;

-- Recreate RLS like DUTYX: users can see and update only themselves
CREATE POLICY "Users can see themselves"
  ON public.users FOR SELECT
  TO authenticated
  USING (id = auth.uid());

CREATE POLICY "Users can update themselves"
  ON public.users FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());
