-- 015_roles_and_permissions.sql
-- מודל ההרשאות החדש: super_admin · division_admin · admin · instructor · user
--
--   super_admin    = מגמת הרבנות עצמה  — הכל, בלי הגבלה
--   division_admin = מפקד המגמה        — כמו מנהל מערכת, אבל לא נוגע במגמת הרבנות
--                                       ובעצמו (אין לו בכלל כפתור עריכה/מחיקה לשם)
--   admin          = קצין              — רואה את מסך חיילי המגמה, מנהל חיילים בלבד
--                                       (לא קצינים, לא מפקד מגמה), בלי דוחות
--                                       ובלי רשימת המשתמשים בכלל
--   instructor     = חייל/חונך         — דף כמו משתמש רגיל
--   user           = משתמש רגיל
--
-- שלוש שכבות אכיפה: ה-UI מסתיר כפתורים, ה-middleware חוסם נתיבים,
-- וכאן ב-DB הכלל נאכף באמת. הסתרת כפתור היא לא אבטחה — קצין יכול
-- לקרוא ל-REST ישירות עם הטוקן שלו.

-- ============================================================
-- 1) פונקציות עזר לתפקידים
-- ============================================================
CREATE OR REPLACE FUNCTION public.current_role()
RETURNS text
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT coalesce((SELECT role FROM public.users WHERE id = auth.uid()), 'anon');
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT public.current_role() = 'super_admin';
$$;

-- מפקד המגמה ומעלה
CREATE OR REPLACE FUNCTION public.is_division_admin_plus()
RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT public.current_role() IN ('super_admin', 'division_admin');
$$;

-- כל מי שרואה את מסך חיילי המגמה
CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT public.current_role() IN ('super_admin', 'division_admin', 'admin');
$$;

-- is_admin נשמר כשם לתפקיד "צוות" — כל הקריאות הקיימות ממשיכות לעבוד
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT public.is_staff();
$$;

-- נרמול דרגה להשוואה: משאיר אותיות עבריות בלבד.
-- "סא''ל" / 'סא"ל' / "סאל" -> "סאל" · "רב סרן" -> "רבסרן"
CREATE OR REPLACE FUNCTION public.normalize_rank(p_rank varchar)
RETURNS text
LANGUAGE sql IMMUTABLE
AS $$
  SELECT regexp_replace(coalesce(p_rank, ''), '[^א-ת]', '', 'g');
$$;

CREATE OR REPLACE FUNCTION public.is_officer_rank(p_rank varchar)
RETURNS boolean
LANGUAGE sql IMMUTABLE
AS $$
  SELECT public.normalize_rank(p_rank)
         IN ('סגם', 'סגן', 'סרן', 'רבסרן', 'סאל', 'אלם', 'תאל', 'אלוף');
$$;

CREATE OR REPLACE FUNCTION public.is_soldier_rank(p_rank varchar)
RETURNS boolean
LANGUAGE sql IMMUTABLE
AS $$
  SELECT public.normalize_rank(p_rank) IN ('טוראי', 'רבט', 'סמל', 'סמר');
$$;

-- איזה תפקיד מותר למי להעניק
CREATE OR REPLACE FUNCTION public.can_assign_role(p_role varchar)
RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT CASE public.current_role()
    WHEN 'super_admin'    THEN p_role IN ('super_admin', 'division_admin', 'admin', 'instructor', 'user')
    WHEN 'division_admin' THEN p_role IN ('admin', 'instructor', 'user')
    WHEN 'admin'          THEN p_role = 'instructor'
    ELSE false
  END;
$$;

-- ============================================================
-- 2) מי רשאי לגעת במי
-- ============================================================

-- ניהול משתמשים (מסך ניהול המשתמשים)
CREATE OR REPLACE FUNCTION public.can_manage_user(p_user_id uuid)
RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT CASE public.current_role()
    WHEN 'super_admin' THEN true
    WHEN 'division_admin' THEN
      p_user_id <> auth.uid()
      AND coalesce((SELECT role FROM public.users WHERE id = p_user_id), '')
          NOT IN ('super_admin', 'division_admin')
    ELSE false
  END;
$$;

-- ניהול חיילים (מסך חיילי המגמה)
CREATE OR REPLACE FUNCTION public.can_manage_soldier(p_soldier_id uuid)
RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT CASE public.current_role()
    WHEN 'super_admin' THEN true
    WHEN 'division_admin' THEN
      (SELECT user_id FROM public.soldiers WHERE id = p_soldier_id) IS DISTINCT FROM auth.uid()
    WHEN 'admin' THEN
      EXISTS (
        SELECT 1
        FROM public.soldiers s
        JOIN public.users u ON u.id = s.user_id
        WHERE s.id = p_soldier_id
          AND u.role = 'instructor'
          AND NOT public.is_officer_rank(s.rank)
      )
    ELSE false
  END;
$$;

-- ============================================================
-- 3) מיפוי קודי התפקיד הקיימים
-- הסדר קריטי: קודם admin -> super_admin, אחר כך commander -> division_admin,
-- ורק בסוף officer -> admin. אחרת הערכים מתערבבים.
-- ============================================================
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;

UPDATE public.users SET role = 'super_admin'    WHERE role = 'admin';
UPDATE public.users SET role = 'division_admin' WHERE role = 'commander';
UPDATE public.users SET role = 'admin'          WHERE role = 'officer';

ALTER TABLE public.users ADD CONSTRAINT users_role_check
  CHECK (role IN ('super_admin', 'division_admin', 'admin', 'instructor', 'user'));

-- ============================================================
-- 4) מדיניויות RLS
-- ============================================================

-- רשימת המשתמשים: רק מפקד המגמה ומעלה. קצין לא רואה אותה בכלל.
DROP POLICY IF EXISTS "Admins can view all users" ON public.users;
DROP POLICY IF EXISTS "Division admins can view all users" ON public.users;
CREATE POLICY "Division admins can view all users"
  ON public.users FOR SELECT
  TO authenticated
  USING (public.is_division_admin_plus());

-- חיילים: קריאה לכל הצוות, כתיבה ישירה רק למפקד המגמה ומעלה.
-- קצין כותב דרך הפונקציה בלבד (SECURITY DEFINER) — אחרת הוא יכול
-- לשנות מפקד ישירות דרך ה-REST ולעקוף את כל הבדיקות.
DROP POLICY IF EXISTS "Admins manage soldiers" ON public.soldiers;
DROP POLICY IF EXISTS "Staff can view soldiers" ON public.soldiers;
DROP POLICY IF EXISTS "Division admins manage soldiers" ON public.soldiers;

CREATE POLICY "Staff can view soldiers"
  ON public.soldiers FOR SELECT
  TO authenticated
  USING (public.is_staff());

CREATE POLICY "Division admins manage soldiers"
  ON public.soldiers FOR ALL
  TO authenticated
  USING (public.is_division_admin_plus())
  WITH CHECK (public.is_division_admin_plus());

-- בקשות אימון: קריאה לכל הצוות
DROP POLICY IF EXISTS "Admins can view all requests" ON public.training_requests;
DROP POLICY IF EXISTS "Staff can view all requests" ON public.training_requests;
CREATE POLICY "Staff can view all requests"
  ON public.training_requests FOR SELECT
  TO authenticated
  USING (public.is_staff());

-- ============================================================
-- 5) יצירת משתמש — עם אכיפת תפקידים
-- ============================================================
DROP FUNCTION IF EXISTS public.admin_create_user(varchar,varchar,varchar,varchar,varchar,varchar,uuid,varchar,varchar,boolean);

CREATE OR REPLACE FUNCTION public.admin_create_user(
  p_personal_id   varchar,
  p_full_name     varchar,
  p_password      varchar,
  p_phone         varchar DEFAULT NULL,
  p_rank          varchar DEFAULT NULL,
  p_role          varchar DEFAULT 'user',
  p_commander_id  uuid    DEFAULT NULL,
  p_unit_symbol   varchar DEFAULT NULL,
  p_military_role varchar DEFAULT NULL,
  p_make_soldier  boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, auth
AS $$
DECLARE
  v_uid      uuid;
  v_email    varchar;
  v_unit     varchar;
  v_actor    text;
BEGIN
  v_actor := public.current_role();

  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'אין הרשאה לבצע פעולה זו';
  END IF;

  IF coalesce(btrim(p_personal_id), '') = '' OR coalesce(btrim(p_full_name), '') = '' THEN
    RAISE EXCEPTION 'שם מלא ומספר אישי הם שדות חובה';
  END IF;

  IF coalesce(btrim(p_password), '') = '' THEN
    RAISE EXCEPTION 'סיסמה היא שדה חובה למשתמש חדש';
  END IF;

  IF p_role NOT IN ('super_admin', 'division_admin', 'admin', 'instructor', 'user') THEN
    RAISE EXCEPTION 'תפקיד במערכת לא תקין';
  END IF;

  -- מה מותר למי להעניק
  IF NOT public.can_assign_role(p_role) THEN
    RAISE EXCEPTION 'אין לך הרשאה ליצור משתמש בתפקיד זה';
  END IF;

  -- קצין מנהל חיילים בלבד — לא יוצר משתמשים רגילים
  IF v_actor = 'admin' THEN
    IF NOT p_make_soldier THEN
      RAISE EXCEPTION 'קצין יכול להוסיף חיילים בלבד';
    END IF;
    IF NOT public.is_soldier_rank(p_rank) THEN
      RAISE EXCEPTION 'קצין יכול להוסיף חיילים בדרגות חיילים בלבד';
    END IF;
  END IF;

  IF p_make_soldier THEN
    IF coalesce(btrim(p_rank), '') = '' THEN
      RAISE EXCEPTION 'דרגה היא שדה חובה לחייל מגמה';
    END IF;

    -- המפקד הישיר חייב להיות מפקד המגמה או קצין — לא חייל
    IF p_commander_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1
        FROM public.soldiers s
        JOIN public.users u ON u.id = s.user_id
        WHERE s.id = p_commander_id
          AND u.role IN ('division_admin', 'admin')
      ) THEN
        RAISE EXCEPTION 'מפקד ישיר חייב להיות מפקד המגמה או קצין';
      END IF;
    END IF;
  END IF;

  v_unit := NULLIF(btrim(coalesce(p_unit_symbol, '')), '');
  IF v_unit IS NULL THEN
    SELECT unit_symbol INTO v_unit FROM public.users WHERE id = auth.uid();
  END IF;

  IF v_unit IS NULL OR btrim(v_unit) = '' THEN
    RAISE EXCEPTION 'סימול יחידה הוא שדה חובה';
  END IF;

  v_email := lower(btrim(p_personal_id)) || '@maal.com';

  IF EXISTS (SELECT 1 FROM auth.users WHERE email = v_email) THEN
    RAISE EXCEPTION 'מספר אישי % כבר קיים במערכת', p_personal_id;
  END IF;

  v_uid := gen_random_uuid();

  INSERT INTO auth.users (
    id, instance_id, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, aud, role, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) VALUES (
    v_uid, '00000000-0000-0000-0000-000000000000', v_email,
    crypt(p_password, gen_salt('bf')), now(),
    jsonb_build_object('provider', 'email', 'providers', ARRAY['email']),
    jsonb_build_object('personal_id', p_personal_id, 'full_name', p_full_name, 'role', p_role),
    'authenticated', 'authenticated', now(), now(), '', '', '', ''
  );

  INSERT INTO auth.identities
    (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  VALUES (
    v_uid, v_uid, v_uid::text,
    jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', false, 'phone_verified', false),
    'email', now(), now(), now()
  );

  INSERT INTO public.users (id, email, personal_id, full_name, role, phone, unit_symbol, military_rank, military_role)
  VALUES (
    v_uid, v_email, btrim(p_personal_id), btrim(p_full_name), p_role,
    NULLIF(btrim(coalesce(p_phone, '')), ''),
    v_unit,
    NULLIF(btrim(coalesce(p_rank, '')), ''),
    NULLIF(btrim(coalesce(p_military_role, '')), '')
  );

  IF p_make_soldier THEN
    INSERT INTO public.soldiers (user_id, rank, commander_id)
    VALUES (v_uid, btrim(p_rank), p_commander_id);
  END IF;

  RETURN v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_user(varchar,varchar,varchar,varchar,varchar,varchar,uuid,varchar,varchar,boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_user(varchar,varchar,varchar,varchar,varchar,varchar,uuid,varchar,varchar,boolean) TO authenticated;

-- ============================================================
-- 6) עריכת משתמש רגיל
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_update_user(
  p_user_id uuid,
  p_full_name text,
  p_personal_id text,
  p_unit_symbol text,
  p_military_rank text,
  p_military_role text,
  p_phone text,
  p_role text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.can_manage_user(p_user_id) THEN
    RAISE EXCEPTION 'אין הרשאה לבצע פעולה זו';
  END IF;

  IF p_unit_symbol IS NULL OR btrim(p_unit_symbol) = '' THEN
    RAISE EXCEPTION 'סימול יחידה הוא שדה חובה';
  END IF;

  IF p_full_name IS NULL OR btrim(p_full_name) = '' THEN
    RAISE EXCEPTION 'שם מלא הוא שדה חובה';
  END IF;

  -- במסך המשתמשים מנהלים משתמשים רגילים בלבד. תפקידי המגמה
  -- (קצין/מפקד מגמה) ניתנים דרך מסך חיילי המגמה, כי הם קשורים לעץ הפיקוד.
  IF p_role NOT IN ('user', 'instructor') THEN
    RAISE EXCEPTION 'תפקיד במערכת לא תקין';
  END IF;

  UPDATE public.users
     SET full_name     = btrim(p_full_name),
         personal_id   = NULLIF(btrim(coalesce(p_personal_id, '')), ''),
         unit_symbol   = btrim(p_unit_symbol),
         military_rank = NULLIF(btrim(coalesce(p_military_rank, '')), ''),
         military_role = NULLIF(btrim(coalesce(p_military_role, '')), ''),
         phone         = NULLIF(btrim(coalesce(p_phone, '')), ''),
         role          = p_role,
         updated_at    = now()
   WHERE id = p_user_id;
END;
$$;

-- ============================================================
-- 7) עריכת חייל מגמה
-- ============================================================
DROP FUNCTION IF EXISTS public.admin_update_soldier(uuid,varchar,varchar,varchar,varchar,varchar,uuid,varchar,varchar);

CREATE OR REPLACE FUNCTION public.admin_update_soldier(
  p_soldier_id    uuid,
  p_full_name     varchar,
  p_personal_id   varchar,
  p_phone         varchar,
  p_rank          varchar,
  p_role          varchar,
  p_commander_id  uuid    DEFAULT NULL,
  p_military_role varchar DEFAULT NULL,
  p_unit_symbol   varchar DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_actor   text;
BEGIN
  IF NOT public.can_manage_soldier(p_soldier_id) THEN
    RAISE EXCEPTION 'אין הרשאה לבצע פעולה זו';
  END IF;

  IF coalesce(btrim(p_rank), '') = '' THEN
    RAISE EXCEPTION 'דרגה היא שדה חובה';
  END IF;

  IF p_role NOT IN ('division_admin', 'admin', 'instructor') THEN
    RAISE EXCEPTION 'תפקיד במערכת לא תקין לחייל מגמה';
  END IF;

  IF NOT public.can_assign_role(p_role) THEN
    RAISE EXCEPTION 'אין לך הרשאה להעניק תפקיד זה';
  END IF;

  IF p_commander_id = p_soldier_id THEN
    RAISE EXCEPTION 'לא ניתן לשייך חייל כמפקד של עצמו';
  END IF;

  SELECT user_id INTO v_user_id FROM public.soldiers WHERE id = p_soldier_id;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'החייל לא נמצא';
  END IF;

  v_actor := public.current_role();

  -- קצין מעדכן חיילים בלבד — לא הופך איש לקצין
  IF v_actor = 'admin' AND NOT public.is_soldier_rank(p_rank) THEN
    RAISE EXCEPTION 'קצין יכול לעדכן חיילים בדרגות חיילים בלבד';
  END IF;

  IF p_commander_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.soldiers s
      JOIN public.users u ON u.id = s.user_id
      WHERE s.id = p_commander_id
        AND u.role IN ('division_admin', 'admin')
    ) THEN
      RAISE EXCEPTION 'מפקד ישיר חייב להיות מפקד המגמה או קצין';
    END IF;
  END IF;

  UPDATE public.users
     SET full_name     = btrim(p_full_name),
         personal_id   = btrim(p_personal_id),
         phone         = NULLIF(btrim(coalesce(p_phone, '')), ''),
         role          = p_role,
         military_rank = btrim(p_rank),
         military_role = NULLIF(btrim(coalesce(p_military_role, '')), ''),
         unit_symbol   = COALESCE(NULLIF(btrim(coalesce(p_unit_symbol, '')), ''), unit_symbol),
         updated_at    = now()
   WHERE id = v_user_id;

  UPDATE public.soldiers
     SET rank         = btrim(p_rank),
         commander_id = p_commander_id
   WHERE id = p_soldier_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_soldier(uuid,varchar,varchar,varchar,varchar,varchar,uuid,varchar,varchar) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_soldier(uuid,varchar,varchar,varchar,varchar,varchar,uuid,varchar,varchar) TO authenticated;

-- ============================================================
-- 8) מחיקה — משתמש רגיל או חייל, לפי מי שאתה
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_delete_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_soldier_id uuid;
BEGIN
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'לא ניתן למחוק את החשבון של עצמך';
  END IF;

  SELECT id INTO v_soldier_id FROM public.soldiers WHERE user_id = p_user_id;

  IF v_soldier_id IS NOT NULL THEN
    IF NOT public.can_manage_soldier(v_soldier_id) THEN
      RAISE EXCEPTION 'אין הרשאה לבצע פעולה זו';
    END IF;

    -- deletion of a commander would orphan his soldiers into roots
    IF EXISTS (SELECT 1 FROM public.soldiers WHERE commander_id = v_soldier_id) THEN
      RAISE EXCEPTION 'יש פקודים תחת חייל זה — יש להעביר אותם למפקד אחר לפני המחיקה';
    END IF;
  ELSE
    IF NOT public.can_manage_user(p_user_id) THEN
      RAISE EXCEPTION 'אין הרשאה לבצע פעולה זו';
    END IF;
  END IF;

  -- public.users מפנה ל-auth.users בלי ON DELETE CASCADE, ולכן מוחקים בסדר הזה
  DELETE FROM public.training_requests WHERE user_id = p_user_id;
  DELETE FROM public.soldiers WHERE user_id = p_user_id;
  DELETE FROM public.users WHERE id = p_user_id;
  DELETE FROM auth.users WHERE id = p_user_id;
END;
$$;

-- ============================================================
-- 9) מוני אימונים — לכל הצוות
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_soldier_training_counts()
RETURNS TABLE (personal_id text, training_count bigint)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    u.personal_id,
    count(tr.id) AS training_count
  FROM public.users u
  LEFT JOIN public.training_requests tr
    ON tr.request_data->'trainee'->>'personalId' = u.personal_id
   AND tr.status = 'approved'
  WHERE public.is_staff()
    AND u.personal_id IS NOT NULL
  GROUP BY u.personal_id;
$$;
