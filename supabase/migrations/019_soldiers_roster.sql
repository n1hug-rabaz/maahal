-- 019_soldiers_roster.sql
-- מסך חיילי המגמה צריך שם, מספר אישי, טלפון ותפקיד מכל חייל — כלומר שילוב
-- של soldiers עם users. קצין מורשה לראות את חיילי המגמה אבל *לא* את טבלת
-- המשתמשים כולה (זו החלטה מפורשת של שלום: קצין לא רואה רשימת משתמשים).
--
-- לכן השילוב נעשה כאן, בשרת: הפונקציה מחזירה בדיוק את חיילי המגמה — לא
-- את שאר המשתמשים במערכת. קצין מקבל את הרשומה שלו ושל חייליו, ותו לא.
--
-- זה מחליף שתי קריאות מהדפדפן (soldiers + users) בקריאה אחת מאובטחת,
-- שעבדה קודם רק כי מפתח ה-anon קרא את כל טבלת המשתמשים.

CREATE OR REPLACE FUNCTION public.soldiers_roster()
RETURNS TABLE (
  soldier_id     uuid,
  user_id        uuid,
  rank           text,
  commander_id   uuid,
  photo_url      text,
  full_name      text,
  personal_id    text,
  phone          text,
  role           text,
  military_role  text
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    s.id,
    s.user_id,
    s.rank,
    s.commander_id,
    s.photo_url,
    u.full_name,
    u.personal_id,
    u.phone,
    u.role,
    u.military_role
  FROM public.soldiers s
  JOIN public.users u ON u.id = s.user_id
  WHERE public.is_staff()
  -- סדר היצירה קובע את סדר העץ: מפקד המגמה, אחריו הקצינים לפי סדר היצירה,
  -- ואחריהם החיילים. אותו סדר בדיוק היה בקריאה הקודמת.
  ORDER BY s.created_at ASC;
$$;

REVOKE ALL ON FUNCTION public.soldiers_roster() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.soldiers_roster() TO authenticated;
