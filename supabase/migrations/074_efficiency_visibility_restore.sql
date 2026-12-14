-- 074: שחזור שער הנראות של מד היעילות — אחרי ש-068 שכתב את הפונקציה בלי השער
--
-- 021 קבעה: מספר האימונים שממנו נגזר המד לא נחשף למי שאסור לו לראות את המד.
-- 068 החליפה את מקור הספירה (משיבוצים בפועל במקום `trainee.personalId`),
-- אבל שמרה רק `is_staff()` — ולכן קצין קיבל מספרים של קצינים ומפקדים,
-- וחייל קיבל שורה ריקה במקום כלום. הבדיקה verify_efficiency_visibility
-- תופסת בדיוק את זה.
--
-- השער מוחזר: can_see_efficiency(u.id) וגם היות המושא חייל במגמה.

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
  LEFT JOIN public.training_assignments a ON a.user_id = u.id
  LEFT JOIN public.training_requests tr
         ON tr.id = a.request_id AND tr.status = 'approved'
  WHERE public.can_see_efficiency(u.id)
    AND u.personal_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.soldiers s WHERE s.user_id = u.id)
  GROUP BY u.personal_id;
$$;

REVOKE ALL ON FUNCTION public.admin_soldier_training_counts() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_soldier_training_counts() TO authenticated;
