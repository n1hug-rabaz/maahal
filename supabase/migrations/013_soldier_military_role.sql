-- 013_soldier_military_role.sql
-- הוספת תפקיד צבאי (military_role) לחיילי המגמה.
--
-- למה: כל חונך הוא בסוף גם משתמש במערכת. התפקיד *במערכת* נגזר מהדרגה
-- (INSTRUCTOR / OFFICER / COMMANDER), אבל לתצוגה בברכת המשתמש ובמסך שלו
-- צריך גם את התפקיד הצבאי שלו (למשל "חונך", "מפקד מגמה").
--
-- גם סימול היחידה של כל חיילי המגמה קבוע: "המרכז לאימונים לוגיסטיים"
-- (נשלח מפורשות מהטופס, ולכן אין כאן ברירת מחדל חדשה).

-- 1) יצירת משתמש — עם תפקיד צבאי
DROP FUNCTION IF EXISTS public.admin_create_user(varchar,varchar,varchar,varchar,varchar,varchar,uuid,varchar,boolean);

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
  v_uid   uuid;
  v_email varchar;
  v_unit  varchar;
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

-- 2) עדכון חייל — עם תפקיד צבאי (מסונכרן ל-users)
DROP FUNCTION IF EXISTS public.admin_update_soldier(uuid,varchar,varchar,varchar,varchar,varchar,uuid);

CREATE OR REPLACE FUNCTION public.admin_update_soldier(
  p_soldier_id    uuid,
  p_full_name     varchar,
  p_personal_id   varchar,
  p_phone         varchar,
  p_rank          varchar,
  p_role          varchar,
  p_commander_id  uuid    DEFAULT NULL,
  p_military_role varchar DEFAULT NULL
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

  IF p_commander_id = p_soldier_id THEN
    RAISE EXCEPTION 'לא ניתן לשייך חייל כמפקד של עצמו';
  END IF;

  SELECT user_id INTO v_user_id FROM public.soldiers WHERE id = p_soldier_id;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'החייל לא נמצא';
  END IF;

  UPDATE public.users
     SET full_name     = btrim(p_full_name),
         personal_id   = btrim(p_personal_id),
         phone         = NULLIF(btrim(coalesce(p_phone, '')), ''),
         role          = p_role,
         military_rank = btrim(p_rank),
         military_role = NULLIF(btrim(coalesce(p_military_role, '')), ''),
         updated_at    = now()
   WHERE id = v_user_id;

  UPDATE public.soldiers
     SET rank         = btrim(p_rank),
         commander_id = p_commander_id
   WHERE id = p_soldier_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_soldier(uuid,varchar,varchar,varchar,varchar,varchar,uuid,varchar) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_soldier(uuid,varchar,varchar,varchar,varchar,varchar,uuid,varchar) TO authenticated;
