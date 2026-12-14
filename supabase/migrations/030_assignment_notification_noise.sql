-- תיקון רעש בהתראות שיבוץ.
--
-- אישור אימון מוחק את השיבוץ הקודם ומכניס שיבוץ חדש. בלי התיקון הזה:
--   * מי שהיה משובץ ונשאר מקבל "הוסרת משיבוץ" ואז "שובצת לאימון" — שני רעשים.
--   * מי שהיה משובץ מקבל שוב "שובצת" גם כשלא באמת חדש.
-- לכן: בזמן אישור שומרים את השיבוץ הקודם, משתיקים את הטריגרים, ומתריעים
-- רק על מי שבאמת נוסף או באמת הוסר.

-- ===== עזרים =====

CREATE OR REPLACE FUNCTION public.array_diff(a uuid[], b uuid[])
RETURNS uuid[]
LANGUAGE sql IMMUTABLE
AS $$
  SELECT coalesce(ARRAY(SELECT unnest(a) EXCEPT SELECT unnest(b)), '{}');
$$;

-- המשובצים שהיו לפני הפעולה הנוכחית (נקבע זמנית על ידי approve_training)
CREATE OR REPLACE FUNCTION public.prev_assignees()
RETURNS uuid[]
LANGUAGE sql STABLE
AS $$
  SELECT coalesce(
    string_to_array(nullif(current_setting('maal.prev_assignees', true), ''), ',')::uuid[],
    '{}');
$$;

-- האם להשתיק התראות שיבוץ בזמן הפעולה הנוכחית
CREATE OR REPLACE FUNCTION public.assignments_silent()
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT coalesce(current_setting('maal.silent_assignments', true), '') = 'on';
$$;

-- ===== הטריגר: לא מתריע בזמן אישור =====

CREATE OR REPLACE FUNCTION public.notify_assignment_event()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request uuid;
  v_date    text;
  v_label   text;
BEGIN
  v_request := coalesce(NEW.request_id, OLD.request_id);

  -- הבקשה כבר לא קיימת (מחיקה שגררה את השיבוץ) — אין למי להתריע
  IF v_request IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.training_requests WHERE id = v_request
  ) THEN
    RETURN NULL;
  END IF;

  -- בזמן אישור הפונקציה עצמה מתריעה, כדי לא לשלוח "הוסרת" ואז "שובצת"
  IF public.assignments_silent() THEN
    RETURN NULL;
  END IF;

  SELECT coalesce(request_data -> 'times' -> 0 ->> 'date', '')
    INTO v_date FROM public.training_requests WHERE id = v_request;
  v_label := CASE WHEN v_date <> '' THEN to_char(v_date::date, 'DD/MM/YYYY') ELSE 'ללא תאריך' END;

  IF TG_OP = 'INSERT' THEN
    IF NEW.user_id = ANY (public.prev_assignees()) THEN
      RETURN NULL; -- כבר היה משובץ
    END IF;
    PERFORM public.notify_users(
      ARRAY[NEW.user_id],
      CASE WHEN NEW.is_lead_instructor THEN 'training_lead_assigned' ELSE 'training_assigned' END,
      NEW.request_id,
      CASE WHEN NEW.is_lead_instructor THEN 'שובצת כחונך מוביל' ELSE 'שובצת לאימון' END,
      CASE WHEN NEW.is_lead_instructor
           THEN 'שובצת כחונך מוביל לאימון ל-' || v_label || '. איתך יוצרים קשר.'
           ELSE 'שובצת לאימון ל-' || v_label || '.' END,
      jsonb_build_object('date', v_date));

  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.notify_users(
      ARRAY[OLD.user_id], 'training_unassigned', OLD.request_id,
      'הוסרת משיבוץ לאימון',
      'לא תהיה חלק מהאימון ל-' || v_label || '.',
      jsonb_build_object('date', v_date));
  END IF;

  RETURN NULL;
END $$;

-- ===== הטריגר הראשי: גם הוא לא מתריע על "אושר" למי שכבר היה משובץ =====

CREATE OR REPLACE FUNCTION public.notify_training_request_event()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_date    text;
  v_label   text;
  v_names   text;
  v_new_ids uuid[];
BEGIN
  v_date := coalesce(NEW.request_data -> 'times' -> 0 ->> 'date', '');
  v_label := CASE WHEN v_date <> '' THEN to_char(v_date::date, 'DD/MM/YYYY') ELSE 'ללא תאריך' END;

  SELECT string_agg(value, ',') INTO v_names
    FROM jsonb_array_elements_text(coalesce(NEW.request_data -> 'trainingIds', '[]'::jsonb));

  IF TG_OP = 'INSERT' THEN
    IF NEW.status IN ('pending', 'approved') THEN
      PERFORM public.notify_users(
        public.staff_user_ids(), 'training_created', NEW.id,
        'נכנסה בקשת אימון חדשה',
        'אימון ל-' || v_label || '. ממתין לאישור ושיבוץ.',
        jsonb_build_object('trainingIds', coalesce(NEW.request_data -> 'trainingIds', '[]'::jsonb),
                           'date', v_date, 'names', coalesce(v_names, '')));
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'approved' THEN
      PERFORM public.notify_users(
        ARRAY[NEW.user_id], 'training_approved', NEW.id,
        'האימון שלך אושר',
        'האימון ל-' || v_label || ' אושר ושובצו לו קצין וחונכים.',
        jsonb_build_object('date', v_date, 'names', coalesce(v_names, '')));

      -- רק מי שבאמת נוסף באישור הזה (לא מי שהיה משובץ קודם)
      v_new_ids := public.array_diff(public.assigned_user_ids(NEW.id), public.prev_assignees());
      PERFORM public.notify_users(
        v_new_ids, 'training_assigned', NEW.id,
        'שובצת לאימון חדש',
        'שובצת לאימון ל-' || v_label || '.',
        jsonb_build_object('date', v_date, 'names', coalesce(v_names, '')));

    ELSIF NEW.status = 'rejected' THEN
      PERFORM public.notify_users(
        ARRAY[NEW.user_id], 'training_rejected', NEW.id,
        'האימון שלך נדחה',
        'סיבת הדחייה: ' || coalesce(NEW.rejection_reason, 'לא צוינה'),
        jsonb_build_object('date', v_date, 'reason', coalesce(NEW.rejection_reason, ''),
                           'names', coalesce(v_names, '')));

    ELSIF NEW.status = 'cancelled' THEN
      PERFORM public.notify_users(
        ARRAY[NEW.user_id] || public.assigned_user_ids(NEW.id) || public.staff_user_ids(),
        'training_cancelled', NEW.id,
        'האימון בוטל',
        'האימון ל-' || v_label || ' בוטל. סיבת הביטול: ' || coalesce(NEW.cancellation_reason, 'לא צוינה'),
        jsonb_build_object('date', v_date, 'reason', coalesce(NEW.cancellation_reason, ''),
                           'names', coalesce(v_names, '')));
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.request_data IS DISTINCT FROM OLD.request_data THEN
    PERFORM public.notify_users(
      ARRAY[NEW.user_id] || public.assigned_user_ids(NEW.id),
      'training_updated', NEW.id,
      'פרטי האימון עודכנו',
      'פרטי האימון ל-' || v_label || ' שונו' ||
        CASE WHEN coalesce(NEW.edit_reason, '') <> '' THEN '. הסבר: ' || NEW.edit_reason ELSE '.' END,
      jsonb_build_object('date', v_date, 'reason', coalesce(NEW.edit_reason, ''),
                         'names', coalesce(v_names, '')));
  END IF;

  RETURN NEW;
END $$;

-- ===== approve_training: משתיק, ואז מתריע רק על מי שהוסר באמת =====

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
  v_status  text;
  v_count   int;
  v_prev    uuid[];
  v_new     uuid[];
  v_removed uuid[];
  v_date    text;
  v_label   text;
BEGIN
  IF NOT public.can_decide_training() THEN
    RAISE EXCEPTION 'אין הרשאה לאשר אימון';
  END IF;

  SELECT status, coalesce(request_data -> 'times' -> 0 ->> 'date', '')
    INTO v_status, v_date
    FROM public.training_requests WHERE id = p_request_id;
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

  v_label := CASE WHEN v_date <> '' THEN to_char(v_date::date, 'DD/MM/YYYY') ELSE 'ללא תאריך' END;

  -- השיבוץ שהיה, כדי לדעת בהמשך מי באמת הוסר
  v_prev := coalesce(
    (SELECT array_agg(user_id) FROM public.training_assignments WHERE request_id = p_request_id),
    '{}');

  -- משתיקים את התראות השיבוץ, ומתריעים כאן במפורש
  PERFORM set_config('maal.silent_assignments', 'on', true);
  PERFORM set_config('maal.prev_assignees', array_to_string(v_prev, ','), true);

  DELETE FROM public.training_assignments WHERE request_id = p_request_id;

  INSERT INTO public.training_assignments (request_id, user_id, assignment_role, is_lead_instructor)
  VALUES (p_request_id, p_officer_id, 'officer', false);

  IF array_length(p_instructor_ids, 1) > 0 THEN
    INSERT INTO public.training_assignments (request_id, user_id, assignment_role, is_lead_instructor)
    SELECT p_request_id, t.uid, 'instructor', (t.uid = p_lead_instructor_id)
      FROM unnest(p_instructor_ids) AS t(uid);
  END IF;

  v_new := ARRAY[p_officer_id] || coalesce(p_instructor_ids, '{}');
  v_removed := public.array_diff(v_prev, v_new);

  PERFORM set_config('maal.silent_assignments', 'off', true);

  -- מי שהוסר באמת
  PERFORM public.notify_users(
    v_removed, 'training_unassigned', p_request_id,
    'הוסרת משיבוץ לאימון',
    'לא תהיה חלק מהאימון ל-' || v_label || '.',
    jsonb_build_object('date', v_date));

  -- חונך מוביל חדש (אם יש)
  IF p_lead_instructor_id IS NOT NULL
     AND NOT (p_lead_instructor_id = ANY (v_prev)) THEN
    PERFORM public.notify_users(
      ARRAY[p_lead_instructor_id], 'training_lead_assigned', p_request_id,
      'שובצת כחונך מוביל',
      'שובצת כחונך מוביל לאימון ל-' || v_label || '. איתך יוצרים קשר.',
      jsonb_build_object('date', v_date));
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
REVOKE ALL ON FUNCTION public.array_diff(uuid[], uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.array_diff(uuid[], uuid[]) TO authenticated;
