-- התראות שיבוץ חוזרות למקום שעובד.
--
-- טריגר השיבוץ לא ייצר התראות בפועל (בדיקה ישירה מוכיחה שהשורה נוספה אבל
-- ההתראה לא נוצרה), וגוף בקשת האימון לא התריע על שיבוץ. התוצאה: משובצים
-- לא קיבלו הודעה על שיבוץ.
--
-- עכשיו גוף בקשת האימון מתריע לכל משובץ, עם הנוסח המתאים לתפקידו, וזהו
-- המקור היחיד — כדי שלא יחזרו הכפילויות.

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

      -- הודעה לכל משובץ, עם הנוסח המתאים לתפקידו.
      -- זהו המקור היחיד להתראות שיבוץ: טריגר השיבוץ עצמו לא מתריע.
      DECLARE
        r record;
      BEGIN
        FOR r IN
          SELECT a.user_id, a.is_lead_instructor
            FROM public.training_assignments a
           WHERE a.request_id = NEW.id
        LOOP
          PERFORM public.notify_users(
            ARRAY[r.user_id],
            CASE WHEN r.is_lead_instructor THEN 'training_lead_assigned' ELSE 'training_assigned' END,
            NEW.id,
            CASE WHEN r.is_lead_instructor THEN 'שובצת כחונך מוביל' ELSE 'שובצת לאימון' END,
            CASE WHEN r.is_lead_instructor
                 THEN 'שובצת כחונך מוביל לאימון ל-' || v_label || '. איתך יוצרים קשר.'
                 ELSE 'שובצת לאימון ל-' || v_label || '.' END,
            jsonb_build_object('date', v_date, 'names', coalesce(v_names, '')));
        END LOOP;
      END;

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
