-- 010_soldiers.sql
-- חיילי המגמה: טבלת soldiers + הרחבת מודל התפקידים + הפונקציות ליצירה ולעדכון.
--
-- המודל:
--   users.role = admin | user | commander | officer | instructor
--   soldiers   = הנתונים הייחודיים למגמה (דרגה, עץ פיקוד, תמונה) + קישור לחשבון המשתמש
--
-- התפקיד נגזר מהדרגה ומיקום בעץ, ומחושב ב-lib/roles.ts (מקור אמת אחד לרשימות הדרגות)
-- ונשלח לכאן כפרמטר מאומת — כדי שלא תהיה רשימת דרגות כפולה גם ב-SQL.

-- 1) הרחבת רשימת התפקידים המותרים ב-users
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check
  CHECK (role IN ('admin', 'user', 'commander', 'officer', 'instructor'));

-- 2) טבלת חיילי המגמה — עץ פיקוד עם הפניה עצמית
CREATE TABLE IF NOT EXISTS public.soldiers (
  id           uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id      uuid NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  rank         text NOT NULL,
  commander_id uuid REFERENCES public.soldiers(id) ON DELETE SET NULL,
  photo_url    text,
  created_at   timestamptz DEFAULT now(),
  updated_at   timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS soldiers_commander_idx ON public.soldiers(commander_id);

-- 3) הרשאות
ALTER TABLE public.soldiers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage soldiers" ON public.soldiers;
CREATE POLICY "Admins manage soldiers"
  ON public.soldiers FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Soldiers can view own record" ON public.soldiers;
CREATE POLICY "Soldiers can view own record"
  ON public.soldiers FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- 4) עדכון updated_at אוטומטית
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS soldiers_touch_updated_at ON public.soldiers;
CREATE TRIGGER soldiers_touch_updated_at
  BEFORE UPDATE ON public.soldiers
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 5) יצירת משתמש חדש (חייל מגמה או משתמש מערכת).
--    יוצר חשבון אימות + שורת users, ולחיילי המגמה גם שורת soldiers.
--    הדפוס (כולל auth.identities) נלקח מ-DUTYX שעובד בפרודקשן —
--    בלי שורת identity התחברות בסיסמה נכשלת.
CREATE OR REPLACE FUNCTION public.admin_create_user(
  p_personal_id  varchar,
  p_full_name    varchar,
  p_password     varchar,
  p_phone        varchar DEFAULT NULL,
  p_rank         varchar DEFAULT NULL,
  p_role         varchar DEFAULT 'user',
  p_commander_id uuid    DEFAULT NULL,
  p_make_soldier boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, auth
AS $$
DECLARE
  v_uid   uuid;
  v_email varchar;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'אין הרשאה לבצע פעולה זו';
  END IF;

  IF coalesce(btrim(p_personal_id), '') = '' OR coalesce(btrim(p_full_name), '') = '' THEN
    RAISE EXCEPTION 'שם מלא ומספר אישי הם שדות חובה';
  END IF;

  IF coalesce(btrim(p_password), '') = '' THEN
    RAISE EXCEPTION 'סיסמה היא שדה חובה למשתמש חדש';
  END IF;

  IF p_role NOT IN ('user', 'commander', 'officer', 'instructor', 'admin') THEN
    RAISE EXCEPTION 'תפקיד במערכת לא תקין';
  END IF;

  IF p_make_soldier AND coalesce(btrim(p_rank), '') = '' THEN
    RAISE EXCEPTION 'דרגה היא שדה חובה לחייל מגמה';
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

  INSERT INTO public.users (id, email, personal_id, full_name, role, phone)
  VALUES (
    v_uid, v_email, btrim(p_personal_id), btrim(p_full_name), p_role,
    NULLIF(btrim(coalesce(p_phone, '')), '')
  );

  IF p_make_soldier THEN
    INSERT INTO public.soldiers (user_id, rank, commander_id)
    VALUES (v_uid, btrim(p_rank), p_commander_id);
  END IF;

  RETURN v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_user(varchar,varchar,varchar,varchar,varchar,varchar,uuid,boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_user(varchar,varchar,varchar,varchar,varchar,varchar,uuid,boolean) TO authenticated;

-- 6) עדכון חייל מגמה — שינוי דרגה, מעבר מפקד ותפקיד נגזר
CREATE OR REPLACE FUNCTION public.admin_update_soldier(
  p_soldier_id   uuid,
  p_full_name    varchar,
  p_personal_id  varchar,
  p_phone        varchar,
  p_rank         varchar,
  p_role         varchar,
  p_commander_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'אין הרשאה לבצע פעולה זו';
  END IF;

  IF coalesce(btrim(p_rank), '') = '' THEN
    RAISE EXCEPTION 'דרגה היא שדה חובה';
  END IF;

  IF p_role NOT IN ('commander', 'officer', 'instructor') THEN
    RAISE EXCEPTION 'תפקיד במערכת לא תקין לחייל מגמה';
  END IF;

  -- חייל לא יכול להיות המפקד של עצמו
  IF p_commander_id = p_soldier_id THEN
    RAISE EXCEPTION 'לא ניתן לשייך חייל כמפקד של עצמו';
  END IF;

  SELECT user_id INTO v_user_id FROM public.soldiers WHERE id = p_soldier_id;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'החייל לא נמצא';
  END IF;

  UPDATE public.users
     SET full_name   = btrim(p_full_name),
         personal_id = btrim(p_personal_id),
         phone       = NULLIF(btrim(coalesce(p_phone, '')), ''),
         role        = p_role,
         updated_at  = now()
   WHERE id = v_user_id;

  UPDATE public.soldiers
     SET rank         = btrim(p_rank),
         commander_id = p_commander_id
   WHERE id = p_soldier_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_soldier(uuid,varchar,varchar,varchar,varchar,varchar,uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_soldier(uuid,varchar,varchar,varchar,varchar,varchar,uuid) TO authenticated;

-- 7) מונים נגזרים — כמה אימונים ביצע כל חונך, לפי מספר אישי
--    users.personal_id מול training_requests.request_data->'trainee'->>'personalId'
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
  WHERE public.is_admin()
    AND u.personal_id IS NOT NULL
  GROUP BY u.personal_id;
$$;
