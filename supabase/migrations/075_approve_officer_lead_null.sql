-- 075: אישור עם קצין בלבד — תיקון NULL בעמודת is_lead_instructor
--
-- approve_training (064) כותבת `(p_lead_instructor_id = p_officer_id)`.
-- כשהוא NULL (אישור עם קצין בלבד, בלי חונכים) הביטוי הוא NULL ולא false,
-- והעמודה `is_lead_instructor` היא NOT NULL — ולכן כל האישור נופל ב-23502
-- ולא נוצר שיבוץ. verify_training_approval תופסת את זה.
--
-- השינוי היחיד בבלוק: coalesce(..., false) בשני ה-INSERT.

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
  v_status text;
  v_count  int;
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
    SELECT count(*) INTO v_count
      FROM public.users
     WHERE id = ANY(p_instructor_ids) AND role = 'instructor';
    IF v_count <> array_length(p_instructor_ids, 1) THEN
      RAISE EXCEPTION 'ניתן לשבץ רק חונכים';
    END IF;
  END IF;

  -- המוביל: חונך מהרשימה, או הקצין המשובץ
  IF p_lead_instructor_id IS NOT NULL
     AND p_lead_instructor_id <> p_officer_id
     AND NOT (p_lead_instructor_id = ANY(coalesce(p_instructor_ids, '{}'))) THEN
    RAISE EXCEPTION 'המוביל חייב להיות מהחונכים המשובצים או הקצין';
  END IF;

  -- אם יש חונכים, חייב להיות מוביל — אחרת אין עם מי לתאם
  IF array_length(p_instructor_ids, 1) > 0 AND p_lead_instructor_id IS NULL THEN
    RAISE EXCEPTION 'יש לבחור חונך מוביל';
  END IF;

  -- שיבוץ מחדש: מחליפים את השיבוץ הקודם
  DELETE FROM public.training_assignments WHERE request_id = p_request_id;

  INSERT INTO public.training_assignments (request_id, user_id, assignment_role, is_lead_instructor)
  VALUES (p_request_id, p_officer_id, 'officer',
          coalesce(p_lead_instructor_id = p_officer_id, false));

  IF array_length(p_instructor_ids, 1) > 0 THEN
    INSERT INTO public.training_assignments (request_id, user_id, assignment_role, is_lead_instructor)
    SELECT p_request_id, t.uid, 'instructor', coalesce(t.uid = p_lead_instructor_id, false)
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
