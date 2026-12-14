-- 020_roster_visible_to_instructors.sql
-- חייל מגמה רואה את מסך חיילי המגמה — בלי שום אפשרות לפעול בו.
--
-- ההבחנה: "מי רואה את הסגל" (staff + חיילים) ≠ "מי מנהל את הסגל"
-- (staff בלבד, ובתוכו קצין מנהל חיילים בלבד). שני השערים נפרדים,
-- כדי שפתיחת הצפייה לחיילים לא תפתח בטעות גם כתיבה.

CREATE OR REPLACE FUNCTION public.is_roster_viewer()
RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT public.current_role() IN ('super_admin', 'division_admin', 'admin', 'instructor');
$$;

-- מסגל המגמה המשויך למשתמש — נקרא ע"י רואה הסגל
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
  WHERE public.is_roster_viewer()
  ORDER BY s.created_at ASC;
$$;

REVOKE ALL ON FUNCTION public.soldiers_roster() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.soldiers_roster() TO authenticated;

-- מוני האימונים נפתחים לאותה קבוצה, אבל מצומצמים לחיילי המגמה בלבד.
-- אחרת חייל היה מקבל מונה של כל משתמש במערכת לפי מספר אישי.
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
  WHERE public.is_roster_viewer()
    AND u.personal_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.soldiers s WHERE s.user_id = u.id)
  GROUP BY u.personal_id;
$$;
