-- 021_efficiency_visibility.sql
-- מי רואה מדדי יעילות:
--   מגמת הרבנות ומפקד המגמה -> אצל כולם
--   קצין                    -> רק אצל חיילים (חונכים)
--   חייל                    -> בכלל לא, גם לא את שלו
--
-- חשוב: מסתירים לא רק את המדד אלא גם את *המספר* שממנו הוא נגזר.
-- admin_soldier_training_counts מחזיר כמה אימונים ביצע כל חונך, ולכן
-- אם חייל היה מקבל את המספר הזה — המדד היה גלוי לו בעקיפין.
-- לכן השער עובר מ"רואה סגל" (is_roster_viewer) ל-can_see_efficiency.

CREATE OR REPLACE FUNCTION public.can_see_efficiency(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT CASE
    -- למפקד המגמה אין מד יעילות בכלל
    WHEN (SELECT u.role FROM public.users u WHERE u.id = p_user_id) = 'division_admin' THEN false
    ELSE CASE public.current_role()
      WHEN 'super_admin'    THEN true
      WHEN 'division_admin' THEN true
      WHEN 'admin' THEN
        (SELECT u.role FROM public.users u WHERE u.id = p_user_id) = 'instructor'
      ELSE false
    END
  END;
$$;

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
  -- מצומצם לחיילי המגמה, ורק למי שמותר לרואה אותם
  WHERE public.can_see_efficiency(u.id)
    AND u.personal_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.soldiers s WHERE s.user_id = u.id)
  GROUP BY u.personal_id;
$$;
