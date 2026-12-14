-- 024_training_approval_and_assignment.sql
-- אישור, דחייה, עריכה ושיבוץ של בקשות אימון.
--
-- הכללים שנקבעו:
--   * דחייה מחייבת סיבה, והסיבה מוצגת מתחת לתגית "נדחה".
--   * אישור מחייב שיבוץ קצין אחד בדיוק. חונכים — כמה שרוצים, ואחד מהם
--     מוגדר כחונך מוביל (זה שהטלפון שלו מוצג ואיתו יוצרים קשר).
--     חונך בלי קצין אינו אפשרי, וחונכים בלי מוביל אינם אפשריים.
--   * אישור, דחייה ועריכה של בקשה מאושרת — מגמת הרבנות ומפקד המגמה בלבד.
--     קצין אינו מאשר.
--   * עריכה של בקשה מאושרת מחייבת הסבר.
--   * מי רואה את מי שובץ: מגמת הרבנות, מפקד המגמה, הקצין והחונכים
--     המשובצים רואים את כל המשובצים. מי שהזמין את האימון רואה רק את
--     הקצין ואת החונך המוביל (אלה שהוא צריך לתאם איתם), ולא את שאר החונכים.
--   * קצין וחונך רואים רק אימונים שהם משובצים אליהם — לא את כולם.

-- ============================================================
-- 1) שיבוצים
-- ============================================================
CREATE TABLE IF NOT EXISTS public.training_assignments (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id     uuid NOT NULL REFERENCES public.training_requests(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  -- התפקיד בעת השיבוץ: קצין או חונך
  assignment_role text NOT NULL CHECK (assignment_role IN ('officer', 'instructor')),
  is_lead_instructor boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, user_id)
);

-- קצין אחד בדיוק לאימון
CREATE UNIQUE INDEX IF NOT EXISTS training_assignments_one_officer_per_request
  ON public.training_assignments (request_id)
  WHERE assignment_role = 'officer';

-- חונך מוביל אחד בדיוק לאימון
CREATE UNIQUE INDEX IF NOT EXISTS training_assignments_one_lead_per_request
  ON public.training_assignments (request_id)
  WHERE is_lead_instructor;

CREATE INDEX IF NOT EXISTS training_assignments_user_idx
  ON public.training_assignments (user_id);

-- ============================================================
-- 2) שדות החלטה ועריכה על הבקשה
-- ============================================================
ALTER TABLE public.training_requests
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS decided_at       timestamptz,
  ADD COLUMN IF NOT EXISTS decided_by       uuid,
  ADD COLUMN IF NOT EXISTS edit_reason      text,
  ADD COLUMN IF NOT EXISTS edited_at        timestamptz;

-- ============================================================
-- 3) פונקציות הרשאה
-- ============================================================

-- מי רשאי להחליט על אימון (אישור / דחייה / עריכה)
CREATE OR REPLACE FUNCTION public.can_decide_training()
RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT public.is_division_admin_plus();
$$;

-- האם הפועל משובץ לבקשה הזו
CREATE OR REPLACE FUNCTION public.is_assigned_to(p_request_id uuid)
RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.training_assignments a
    WHERE a.request_id = p_request_id AND a.user_id = auth.uid()
  );
$$;

-- מי רשאי לראות את הבקשה: הצוות, מי שהזמין, ומי שמשובץ אליה
CREATE OR REPLACE FUNCTION public.can_see_request(p_request_id uuid)
RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT public.is_division_admin_plus()
      OR EXISTS (
           SELECT 1 FROM public.training_requests r
           WHERE r.id = p_request_id AND r.user_id = auth.uid()
         )
      OR public.is_assigned_to(p_request_id);
$$;

-- מי רשאי לראות את *כל* המשובצים (לעומת קצין וחונך מוביל בלבד)
CREATE OR REPLACE FUNCTION public.can_see_all_assignments(p_request_id uuid)
RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = public
AS $$
  SELECT public.is_division_admin_plus() OR public.is_assigned_to(p_request_id);
$$;

-- ============================================================
-- 4) מדיניויות גישה
-- ============================================================

-- שיבוצים: קריאה למי שרואה את הבקשה. הקצין והחונך המוביל גלויים גם
-- למי שהזמין את האימון; שאר החונכים — רק למי שרואה את כל המשובצים.
ALTER TABLE public.training_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Assignments visible with request" ON public.training_assignments;
CREATE POLICY "Assignments visible with request"
  ON public.training_assignments FOR SELECT
  TO authenticated
  USING (
    public.can_see_request(request_id)
    AND (
      public.can_see_all_assignments(request_id)
      OR assignment_role = 'officer'
      OR is_lead_instructor
    )
  );

-- בקשות: מדיניות קריאה אחת שמרכזת את כל הכללים
DROP POLICY IF EXISTS "Users can view their own requests" ON public.training_requests;
DROP POLICY IF EXISTS "Admins can view all requests" ON public.training_requests;
DROP POLICY IF EXISTS "Staff can view all requests" ON public.training_requests;
DROP POLICY IF EXISTS "Requests visible to staff owner and assignees" ON public.training_requests;

CREATE POLICY "Requests visible to staff owner and assignees"
  ON public.training_requests FOR SELECT
  TO authenticated
  USING (public.can_see_request(id));

-- אין כתיבה ישירה לטבלת השיבוצים — הכול דרך הפונקציות
REVOKE INSERT, UPDATE, DELETE ON public.training_assignments FROM authenticated;
GRANT SELECT ON public.training_assignments TO authenticated;

-- ============================================================
-- 5) אישור אימון ושיבוץ
-- ============================================================
CREATE OR REPLACE FUNCTION public.approve_training(
  p_request_id         uuid,
  p_officer_id         uuid,
  p_instructor_ids     uuid[] DEFAULT '{}',
  p_lead_instructor_id uuid   DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status    text;
  v_count     int;
BEGIN
  IF NOT public.can_decide_training() THEN
    RAISE EXCEPTION 'אין הרשאה לאשר אימון';
  END IF;

  SELECT status INTO v_status FROM public.training_requests WHERE id = p_request_id;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'הבקשה לא נמצאה';
  END IF;
  IF v_status = 'draft' THEN
    RAISE EXCEPTION 'הבקשה טרם הוגשה';
  END IF;

  IF p_officer_id IS NULL THEN
    RAISE EXCEPTION 'חובה לשבץ קצין לאימון';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_officer_id AND role = 'admin') THEN
    RAISE EXCEPTION 'המשובץ כקצין אינו קצין';
  END IF;

  v_count := coalesce(array_length(p_instructor_ids, 1), 0);

  IF v_count > 0 THEN
    IF p_lead_instructor_id IS NULL THEN
      RAISE EXCEPTION 'יש לבחור חונך מוביל';
    END IF;
    IF NOT (p_lead_instructor_id = ANY(p_instructor_ids)) THEN
      RAISE EXCEPTION 'החונך המוביל חייב להיות בין החונכים המשובצים';
    END IF;
    SELECT count(*) INTO v_count
      FROM public.users
     WHERE id = ANY(p_instructor_ids) AND role = 'instructor';
    IF v_count <> array_length(p_instructor_ids, 1) THEN
      RAISE EXCEPTION 'ניתן לשבץ רק חונכים';
    END IF;
  END IF;

  -- שיבוץ מחדש: מחליפים את השיבוץ הקודם
  DELETE FROM public.training_assignments WHERE request_id = p_request_id;

  INSERT INTO public.training_assignments (request_id, user_id, assignment_role, is_lead_instructor)
  VALUES (p_request_id, p_officer_id, 'officer', false);

  IF array_length(p_instructor_ids, 1) > 0 THEN
    INSERT INTO public.training_assignments (request_id, user_id, assignment_role, is_lead_instructor)
    SELECT p_request_id, t.uid, 'instructor', (t.uid = p_lead_instructor_id)
      FROM unnest(p_instructor_ids) AS t(uid);
  END IF;

  UPDATE public.training_requests
     SET status           = 'approved',
         rejection_reason = NULL,
         decided_at       = now(),
         decided_by       = auth.uid(),
         updated_at       = now()
   WHERE id = p_request_id;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_training(uuid, uuid, uuid[], uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.approve_training(uuid, uuid, uuid[], uuid) TO authenticated;

-- ============================================================
-- 6) דחיית אימון — מחייבת סיבה
-- ============================================================
CREATE OR REPLACE FUNCTION public.reject_training(
  p_request_id uuid,
  p_reason     text
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.can_decide_training() THEN
    RAISE EXCEPTION 'אין הרשאה לדחות אימון';
  END IF;

  IF coalesce(btrim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'חובה לציין סיבת דחייה';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.training_requests WHERE id = p_request_id) THEN
    RAISE EXCEPTION 'הבקשה לא נמצאה';
  END IF;

  -- אימון שנדחה אינו מחזיק שיבוץ
  DELETE FROM public.training_assignments WHERE request_id = p_request_id;

  UPDATE public.training_requests
     SET status           = 'rejected',
         rejection_reason = btrim(p_reason),
         decided_at       = now(),
         decided_by       = auth.uid(),
         updated_at       = now()
   WHERE id = p_request_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reject_training(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.reject_training(uuid, text) TO authenticated;

-- ============================================================
-- 7) עריכת בקשת אימון
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_training_request(
  p_request_id   uuid,
  p_request_data jsonb,
  p_reason       text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner  uuid;
  v_status text;
BEGIN
  SELECT user_id, status INTO v_owner, v_status
    FROM public.training_requests WHERE id = p_request_id;

  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'הבקשה לא נמצאה';
  END IF;

  IF public.can_decide_training() THEN
    -- הצוות עורך כל בקשה. עריכה של בקשה מאושרת מחייבת הסבר.
    IF v_status = 'approved' AND coalesce(btrim(p_reason), '') = '' THEN
      RAISE EXCEPTION 'עריכת אימון מאושר מחייבת הסבר';
    END IF;

    UPDATE public.training_requests
       SET request_data = p_request_data,
           edit_reason  = CASE WHEN v_status = 'approved'
                               THEN btrim(p_reason) ELSE edit_reason END,
           edited_at    = now(),
           updated_at   = now()
     WHERE id = p_request_id;

  ELSIF v_owner = auth.uid() AND v_status = 'pending' THEN
    -- מי שהזמין יכול לתקן כל עוד הבקשה בהמתנה
    UPDATE public.training_requests
       SET request_data = p_request_data,
           updated_at   = now()
     WHERE id = p_request_id;

  ELSE
    RAISE EXCEPTION 'אין הרשאה לערוך את הבקשה';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.update_training_request(uuid, jsonb, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.update_training_request(uuid, jsonb, text) TO authenticated;

-- ============================================================
-- 8) קריאת השיבוצים מהמסך — מסונן לפי מי שמסתכל
-- ============================================================
CREATE OR REPLACE FUNCTION public.training_assignments_visible(p_request_ids uuid[])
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
   WHERE a.request_id = ANY(p_request_ids)
     AND public.can_see_request(a.request_id)
     AND (
       public.can_see_all_assignments(a.request_id)
       OR a.assignment_role = 'officer'
       OR a.is_lead_instructor
     );
$$;

REVOKE ALL ON FUNCTION public.training_assignments_visible(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.training_assignments_visible(uuid[]) TO authenticated;

-- ============================================================
-- 9) עדכון חי גם על השיבוצים
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
      AND tablename = 'training_assignments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.training_assignments;
  END IF;
END;
$$;
