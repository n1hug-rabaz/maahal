-- 078: training_assignments_visible — חישוב הרשאה ברמת השאילתה במקום לכל שורה
--
-- מדידה: השאילתה עצמה לוקחת 1.2ms, אבל עם can_see_request לכל שורה היא
-- לוקחת 121ms על 286 שיבוצים (כ-0.4ms לכל קריאה). לכן מפרקים את בדיקת
-- ההרשאה לשלוש קבוצות מחושבות פעם אחת:
--   · מנהל מגמה ומעלה — רואה הכול
--   · מי שמשובץ לבקשה — רואה את כל השיבוצים שלה
--   · מי שפתח את הבקשה — רואה קצין וחונך מוביל בלבד
-- הסמנטיקה זהה לחלוטין לפונקציה הקודמת; השקילות נבדקה תחת טוקן של כל תפקיד.

-- עותק של הישנה לצורך השוואה, ואז מחיקה בסוף התהליך
CREATE OR REPLACE FUNCTION public.training_assignments_visible_legacy(p_request_ids uuid[] DEFAULT NULL)
RETURNS TABLE (
  request_id uuid, user_id uuid, assignment_role text, is_lead_instructor boolean,
  full_name text, personal_id text, phone text, military_rank text, military_role text
)
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $fn$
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
$fn$;

CREATE OR REPLACE FUNCTION public.training_assignments_visible(p_request_ids uuid[] DEFAULT NULL)
RETURNS TABLE (
  request_id uuid, user_id uuid, assignment_role text, is_lead_instructor boolean,
  full_name text, personal_id text, phone text, military_rank text, military_role text
)
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $fn$
  SELECT a.request_id, a.user_id, a.assignment_role, a.is_lead_instructor,
         u.full_name, u.personal_id, u.phone, u.military_rank, u.military_role
    FROM public.training_assignments a
    JOIN public.users u ON u.id = a.user_id
   WHERE (p_request_ids IS NULL OR a.request_id = ANY(p_request_ids))
     AND (
       -- פעם אחת לשאילתה (InitPlan), ולא פעם לכל שורה
       (SELECT public.is_division_admin_plus())
       OR a.request_id IN (
            SELECT x.request_id FROM public.training_assignments x WHERE x.user_id = auth.uid()
          )
       OR (
            a.request_id IN (
              SELECT r.id FROM public.training_requests r WHERE r.user_id = auth.uid()
            )
            AND (a.assignment_role = 'officer' OR a.is_lead_instructor)
          )
     );
$fn$;

CREATE INDEX IF NOT EXISTS idx_training_assignments_request ON public.training_assignments (request_id);
CREATE INDEX IF NOT EXISTS idx_training_assignments_user ON public.training_assignments (user_id);
CREATE INDEX IF NOT EXISTS idx_training_requests_user ON public.training_requests (user_id);

REVOKE ALL ON FUNCTION public.training_assignments_visible(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.training_assignments_visible(uuid[]) TO authenticated;
REVOKE ALL ON FUNCTION public.training_assignments_visible_legacy(uuid[]) FROM public, anon, authenticated;
