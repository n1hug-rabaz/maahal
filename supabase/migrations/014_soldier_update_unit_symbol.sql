-- 014_soldier_update_unit_symbol.sql
-- עריכת חייל מגמה מעדכנת גם את סימול היחידה שלו.
--
-- למה: חיילי המגמה קיימים כבר כמשתמשים, ולכן הסימול שלהם יכול להיות שגוי
-- מהעבר. 013 הוסיף תפקיד צבאי לעריכה, אבל השאיר את סימול היחידה מחוץ
-- לעדכון — כך שעריכת חייל לא הייתה מתקנת סימול שגוי.
--
-- סימול היחידה נשלח מהאפליקציה (MAGMA_UNIT_SYMBOL ב-lib/roles.ts) כדי
-- שהקבוע העסקי יישאר במקום אחד ולא ייכתב לתוך ה-SQL.

DROP FUNCTION IF EXISTS public.admin_update_soldier(uuid,varchar,varchar,varchar,varchar,varchar,uuid,varchar);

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
