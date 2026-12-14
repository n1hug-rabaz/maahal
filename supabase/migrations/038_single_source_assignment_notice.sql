-- מקור אחד להתראות שיבוץ: טבלת השיבוצים.
--
-- מה שהיה שבור: גוף בקשת האימון התריע על השיבוץ, וגם טריגר השיבוץ התריע —
-- ומנגנון ההשתקה שאמור היה למנוע את הכפילות לא פעל. התוצאה: שתי התראות
-- לאותו אדם על אותו שיבוץ, ושתי דחיפות לאותו טלפון.
--
-- מה שעכשיו:
--   1. גוף בקשת האימון לא מתריע על שיבוץ. הוא מתריע על אישור, דחייה, ביטול
--      ועריכה — למזמין ולמי שקשור.
--   2. טריגר השיבוץ מתריע לכל שיבוץ שנוסף, עם הנוסח המתאים לתפקיד: חונך מוביל
--      מקבל הודעה משלו, ושאר המשובצים מקבלים הודעת שיבוץ.
--
-- כך כל שיבוץ מייצר התראה אחת בדיוק, בלי תלות בהשתקה.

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
