-- 077: training_assignments_visible מאפשר בקשה ללא מזהים
--
-- הבעיה שנמדדה: הדאשבורד קרא לפונקציה רק אחרי שחזרה רשימת הבקשות, כי היא
-- קיבלה את המזהים שלהן. זה יצר גל שני של בקשה שהאריך את זמן הטעינה בכמעט חצי
-- שנייה. עכשיו אפשר לקרוא לה בלי מזהים — והיא מחזירה את כל השיבוצים
-- שהמשתמש רשאי לראות. הסינון נשאר זהה: can_see_request + כלל הנראות.

CREATE OR REPLACE FUNCTION public.training_assignments_visible(p_request_ids uuid[] DEFAULT NULL)
RETURNS TABLE (
  request_id         uuid,
  user_id            uuid,
  assignment_role    text,
  is_lead_instructor boolean,
  full_name          text,
  personal_id        text,
  phone              text,
  military_rank      text,
  military_role      text
)
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT a.request_id, a.user_id, a.assignment_role, a.is_lead_instructor,
         u.full_name, u.personal_id, u.phone, u.military_rank, u.military_role
    FROM public.training_assignments a
    JOIN public.users u ON u.id = a.user_id
   WHERE (p_request_ids IS NULL OR a.request_id = ANY(p_request_ids))
     AND public.can_see_request(a.request_id)
     AND (
       public.can_see_all_assignments(a.request_id)
       OR a.assignment_role = 'officer'
       OR a.is_lead_instructor
     );
$$;

REVOKE ALL ON FUNCTION public.training_assignments_visible(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.training_assignments_visible(uuid[]) TO authenticated;
