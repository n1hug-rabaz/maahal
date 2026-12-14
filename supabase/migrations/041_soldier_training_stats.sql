-- במסגרת הפונקציה אסור לחשוף חיילים למשתמש שאינו בצוות
CREATE OR REPLACE FUNCTION public.is_staff_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users u
     WHERE u.id = auth.uid()
       AND u.role IN ('super_admin', 'division_admin', 'admin')
  );
$$;

-- דוח חיילים: סיכום אימונים לכל חייל במגמה.
--
-- למה פונקציה ולא חישוב בדפדפן: כדי לדעת מה כל חייל עשה צריך להצליב את כל
-- השיבוצים עם כל הבקשות. בדפדפן זה עובד עם עשרה חיילים ונשבר עם מאתיים.
-- כאן המסד מחזיר שורה מוכנה לכל חייל, והמסך רק מציג.
--
-- ה"הושלם" נגזר מהתאריך: אימון מאושר שתאריכו עבר. אין מספרים ידניים.

CREATE OR REPLACE FUNCTION public.soldier_training_stats(
  p_from date DEFAULT NULL,
  p_to   date DEFAULT NULL
)
RETURNS TABLE (
  soldier_id    uuid,
  user_id       uuid,
  full_name     text,
  military_rank text,
  military_role text,
  as_officer    int,
  as_instructor int,
  as_lead       int,
  completed     int,
  planned       int,
  last_training date
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH req AS (
    SELECT
      tr.id,
      tr.status,
      NULLIF(tr.request_data -> 'times' -> 0 ->> 'date', '')::date AS d
    FROM public.training_requests tr
    WHERE tr.status <> 'draft'
  ),
  joined AS (
    SELECT
      s.id            AS soldier_id,
      s.user_id,
      u.full_name     AS full_name,
      s.rank          AS military_rank,
      u.military_role AS military_role,
      a.assignment_role,
      a.is_lead_instructor,
      r.status,
      r.d
    FROM public.soldiers s
    JOIN public.users u ON u.id = s.user_id
    LEFT JOIN public.training_assignments a ON a.user_id = s.user_id
    LEFT JOIN req r ON r.id = a.request_id
    WHERE (p_from IS NULL OR r.d IS NULL OR r.d >= p_from)
      AND (p_to   IS NULL OR r.d IS NULL OR r.d <= p_to)
  )
  SELECT
    j.soldier_id,
    j.user_id,
    j.full_name,
    j.military_rank,
    j.military_role,
    count(*) FILTER (WHERE j.assignment_role = 'officer')::int          AS as_officer,
    count(*) FILTER (WHERE j.assignment_role = 'instructor'
                       AND j.is_lead_instructor IS FALSE)::int          AS as_instructor,
    count(*) FILTER (WHERE j.is_lead_instructor)::int                   AS as_lead,
    count(*) FILTER (WHERE j.status = 'approved' AND j.d < current_date)::int AS completed,
    count(*) FILTER (WHERE j.status = 'approved' AND j.d >= current_date)::int AS planned,
    max(j.d)                                                            AS last_training
  FROM joined j
  WHERE public.is_staff_user()
  GROUP BY j.soldier_id, j.user_id, j.full_name, j.military_rank, j.military_role
  ORDER BY (count(*) FILTER (WHERE j.assignment_role IS NOT NULL)) DESC, j.full_name;
$$;

-- הדוח פתוח לצוות בלבד (מגמת הרבנות ומפקד המגמה)
REVOKE ALL ON FUNCTION public.soldier_training_stats(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.soldier_training_stats(date, date) TO authenticated;
