-- 079: ניקוי אזהרות האבטחה והביצועים של Supabase
--
-- הרצה על הפרויקט (fzgwvclwagvpgazfkgnj) ב-20.10.2026. כל שינוי כאן נבדק
-- מול בדיקות ההרשאות והדאשבורדים, ולא שינה מי רואה מה.
--
-- מה תוקן ומה נשאר בכוונה:
--   · search_path קבוע לכל פונקציה ציבורית — מונע חטיפת סכמה.
--   · ביטול הרצת פונקציות SECURITY DEFINER ל-anon ול-PUBLIC, והענקה מחדש
--     ל-authenticated בלבד. הפונקציות עצמן בודקות הרשאה מבפנים.
--   · מדיניות RLS: auth.uid() נעטף ב-(select auth.uid()) כדי שיוערך פעם
--     אחת לשאילתה ולא לכל שורה; אוחדו מדיניויות כפולות ב-users ובבקשות.
--   · מדיניויות "ALL" פוצלו ל-INSERT/UPDATE/DELETE כדי שלא ייחשבו כפולות
--     מול מדיניות הקריאה.
--   · אינדקסים למפתחות זרים ללא כיסוי, והסרת אינדקס כפול.
--   · pg_trgm הועבר לסכמת extensions (לא היה בשימוש בקוד).

BEGIN;

-- 1. search_path קבוע
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure::text AS sig
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.prokind = 'f' AND p.proconfig IS NULL
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public', r.sig);
  END LOOP;
END $$;

-- 2. אין הרצה ל-anon; authenticated מקבל במפורש
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure::text AS sig
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.prokind = 'f' AND p.prosecdef
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, PUBLIC', r.sig);
  END LOOP;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- 3. מדיניות users: איחוד לשלוש מדיניויות כפולות לאחת
DROP POLICY IF EXISTS "users read own row" ON public.users;
DROP POLICY IF EXISTS "Users can see themselves" ON public.users;
ALTER POLICY "Division admins can view all users" ON public.users
  USING (public.is_division_admin_plus() OR id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Staff can insert training requests" ON public.training_requests;

-- 4. פיצול מדיניויות ALL לפי פעולה
DROP POLICY IF EXISTS "courses write admin" ON public.courses;
CREATE POLICY "courses insert admin" ON public.courses FOR INSERT TO authenticated WITH CHECK (public.is_division_admin_plus());
CREATE POLICY "courses update admin" ON public.courses FOR UPDATE TO authenticated USING (public.is_division_admin_plus()) WITH CHECK (public.is_division_admin_plus());
CREATE POLICY "courses delete admin" ON public.courses FOR DELETE TO authenticated USING (public.is_division_admin_plus());

DROP POLICY IF EXISTS "feedback write own" ON public.learning_feedback;
CREATE POLICY "feedback insert own" ON public.learning_feedback FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "feedback update own" ON public.learning_feedback FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "feedback delete own" ON public.learning_feedback FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Division admins manage soldiers" ON public.soldiers;
CREATE POLICY "soldiers insert admin" ON public.soldiers FOR INSERT TO authenticated WITH CHECK (public.is_division_admin_plus());
CREATE POLICY "soldiers update admin" ON public.soldiers FOR UPDATE TO authenticated USING (public.is_division_admin_plus()) WITH CHECK (public.is_division_admin_plus());
CREATE POLICY "soldiers delete admin" ON public.soldiers FOR DELETE TO authenticated USING (public.is_division_admin_plus());

-- 5. אינדקסים למפתחות זרים, והסרת אינדקס כפול
CREATE INDEX IF NOT EXISTS idx_notifications_request_id ON public.notifications (request_id);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id ON public.push_subscriptions (user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_requests_handled_by ON public.password_reset_requests (handled_by);
CREATE INDEX IF NOT EXISTS idx_password_reset_requests_user_id ON public.password_reset_requests (user_id);
DROP INDEX IF EXISTS public.idx_training_assignments_user;

-- 6. הרחבת pg_trgm לסכמת extensions
ALTER EXTENSION pg_trgm SET SCHEMA extensions;

COMMIT;

-- 7. auth.uid() פעם אחת לשאילתה בכל מדיניות שקיימת
DO $$
DECLARE r record; using_expr text; check_expr text; stmt text;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname, qual, with_check
      FROM pg_policies
     WHERE schemaname = 'public'
       AND (coalesce(qual, '') LIKE '%auth.uid()%' OR coalesce(with_check, '') LIKE '%auth.uid()%')
  LOOP
    using_expr := CASE WHEN r.qual IS NULL THEN NULL
      ELSE regexp_replace(r.qual, '(?<!select )auth\.uid\(\)', '(select auth.uid())', 'g') END;
    check_expr := CASE WHEN r.with_check IS NULL THEN NULL
      ELSE regexp_replace(r.with_check, '(?<!select )auth\.uid\(\)', '(select auth.uid())', 'g') END;

    stmt := format('ALTER POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
    IF using_expr IS NOT NULL THEN stmt := stmt || format(' USING (%s)', using_expr); END IF;
    IF check_expr IS NOT NULL THEN stmt := stmt || format(' WITH CHECK (%s)', check_expr); END IF;
    EXECUTE stmt;
  END LOOP;
END $$;
