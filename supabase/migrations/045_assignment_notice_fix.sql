-- התראות שיבוץ לא הגיעו: הסיבה הייתה בדיקת 'כבר היה משובץ'.
--
-- הבדיקה הזו השוותה את המשובץ לרשימת המשובצים הקודמים שנשמרה בהגדרת session.
-- כשההגדרה נשארה מזוהמת, כל שיבוץ חדש נחשב 'כבר היה משובץ' — וההתראה נבלעה
-- בשקט, בלי שגיאה ובלי סימן.
--
-- ההגנה הזו מיותרת היום: מיגרציה 038 קבעה מקור אחד להתראות שיבוץ, ואין מצב
-- שבו אותו שיבוץ נרשם פעמיים. לכן מסירים אותה, וכל שיבוץ חדש מתריע פעם אחת.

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
