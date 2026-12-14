-- החזרת ההודעה על שיבוץ, אחרי שהוסרה בטעות.
--
-- מה קרה: מיגרציה 036 הסירה את ההודעה 'שובצת לאימון חדש' מגוף בקשת האימון,
-- כי היא נראתה כפילות מול טריגר השיבוץ. אבל מיגרציה 030 משתיקה את טריגר
-- השיבוץ בזמן אישור (assignments_silent), ולכן ההודעה הזו הייתה היחידה —
-- והמשובצים הפסיקו לקבל התראה על שיבוץ.
--
-- נכון לעכשיו: ההודעה חוזרת לכאן, טריגר השיבוץ נשאר שקט בזמן אישור,
-- והגנת הזמן ב-notify_users (מיגרציה 035) מונעת כל כפילות שתיווצר בדרך.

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
