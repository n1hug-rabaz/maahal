-- 016_guard_soldier_user_edit.sql
-- שער חסר שהתגלה בבדיקת ההרשאות: admin_update_user (מסך ניהול המשתמשים)
-- היה יכול לשנות את התפקיד של מי שיש לו שורת soldiers — כלומר להפוך את
-- מפקד המגמה ל-'user' ולהשאיר אותו שורש העץ. מצב לא עקבי.
--
-- התיקון: מי שיש לו רשומת חייל נערך *רק* ממסך חיילי המגמה, דרך
-- admin_update_soldier, ששומר על העץ ועל התפקיד ביחד.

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

  -- חיילי המגמה מנוהלים במסך חיילי המגמה בלבד
  IF EXISTS (SELECT 1 FROM public.soldiers WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'זהו חייל מגמה — יש לערוך אותו ממסך חיילי המגמה';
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
