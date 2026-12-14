-- מערך התראות.
--
-- ההתראות נוצרות במסד ולא במסך: טריגרים על בקשות האימון ועל השיבוצים
-- מייצרים התראה בכל אירוע, כך שאף מסלול במערכת לא יכול "לשכוח" להתריע.
-- כל כתיבה נעשית בפונקציה מאובטחת; המשתמש קורא רק את ההתראות של עצמו.

-- ===== 1. הטבלה =====
CREATE TABLE IF NOT EXISTS public.notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type       text NOT NULL,
  request_id uuid REFERENCES public.training_requests(id) ON DELETE CASCADE,
  title      text NOT NULL,
  body       text,
  data       jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON public.notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS notifications_unread_idx
  ON public.notifications (user_id) WHERE read_at IS NULL;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read their own notifications" ON public.notifications;
CREATE POLICY "Users read their own notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- אין INSERT/UPDATE/DELETE מהדפדפן: הכול דרך פונקציות SECURITY DEFINER.
REVOKE INSERT, UPDATE, DELETE ON public.notifications FROM authenticated, anon;

-- ===== 2. כתיבה =====
CREATE OR REPLACE FUNCTION public.notify_users(
  p_user_ids uuid[],
  p_type     text,
  p_request  uuid,
  p_title    text,
  p_body     text DEFAULT NULL,
  p_data     jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.notifications (user_id, type, request_id, title, body, data)
  SELECT DISTINCT u.id, p_type, p_request, p_title, p_body, p_data
    FROM unnest(p_user_ids) AS ids(id)
    JOIN public.users u ON u.id = ids.id
   WHERE u.id IS NOT NULL;
END $$;

-- הצוות: מגמת הרבנות ומפקד המגמה
CREATE OR REPLACE FUNCTION public.staff_user_ids()
RETURNS uuid[]
LANGUAGE sql SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(array_agg(id), '{}') FROM public.users
   WHERE role IN ('super_admin', 'division_admin');
$$;

-- המשובצים לאימון
CREATE OR REPLACE FUNCTION public.assigned_user_ids(p_request uuid)
RETURNS uuid[]
LANGUAGE sql SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(array_agg(user_id), '{}') FROM public.training_assignments
   WHERE request_id = p_request;
$$;

-- ===== 3. טריגר על בקשות אימון =====
CREATE OR REPLACE FUNCTION public.notify_training_request_event()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_date    text;
  v_label   text;
  v_names   text;
BEGIN
  v_date := coalesce(NEW.request_data -> 'times' -> 0 ->> 'date', '');
  v_label := CASE WHEN v_date <> '' THEN to_char(v_date::date, 'DD/MM/YYYY') ELSE 'ללא תאריך' END;

  -- סוגי האימון (השמות עצמם נמצאים בקטלוג של האפליקציה)
  SELECT string_agg(value, ',') INTO v_names
    FROM jsonb_array_elements_text(coalesce(NEW.request_data -> 'trainingIds', '[]'::jsonb));

  -- בקשה חדשה שהוגשה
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

  -- שינוי סטטוס
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'approved' THEN
      PERFORM public.notify_users(
        ARRAY[NEW.user_id], 'training_approved', NEW.id,
        'האימון שלך אושר',
        'האימון ל-' || v_label || ' אושר ושובצו לו קצין וחונכים.',
        jsonb_build_object('date', v_date, 'names', coalesce(v_names, '')));
      PERFORM public.notify_users(
        public.assigned_user_ids(NEW.id), 'training_assigned', NEW.id,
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

  -- עריכת פרטים (לא שינוי סטטוס)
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

DROP TRIGGER IF EXISTS training_request_notify ON public.training_requests;
CREATE TRIGGER training_request_notify
  AFTER INSERT OR UPDATE ON public.training_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_training_request_event();

-- ===== 4. טריגר על שיבוצים =====
CREATE OR REPLACE FUNCTION public.notify_assignment_event()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_date  text;
  v_label text;
BEGIN
  SELECT coalesce(request_data -> 'times' -> 0 ->> 'date', '')
    INTO v_date FROM public.training_requests WHERE id = coalesce(NEW.request_id, OLD.request_id);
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

DROP TRIGGER IF EXISTS training_assignment_notify ON public.training_assignments;
CREATE TRIGGER training_assignment_notify
  AFTER INSERT OR DELETE ON public.training_assignments
  FOR EACH ROW EXECUTE FUNCTION public.notify_assignment_event();

-- ===== 5. קריאה וסימון כנקרא =====
CREATE OR REPLACE FUNCTION public.mark_notification_read(p_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.notifications SET read_at = now()
   WHERE id = p_id AND user_id = auth.uid() AND read_at IS NULL;
END $$;

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.notifications SET read_at = now()
   WHERE user_id = auth.uid() AND read_at IS NULL;
END $$;

CREATE OR REPLACE FUNCTION public.unread_notifications_count()
RETURNS integer
LANGUAGE sql SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::int FROM public.notifications
   WHERE user_id = auth.uid() AND read_at IS NULL;
$$;

REVOKE ALL ON FUNCTION public.mark_notification_read(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.mark_all_notifications_read() FROM public, anon;
REVOKE ALL ON FUNCTION public.unread_notifications_count() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mark_notification_read(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read() TO authenticated;
GRANT EXECUTE ON FUNCTION public.unread_notifications_count() TO authenticated;

-- ===== 6. עדכון חי =====
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END $$;

-- ===== 7. מנויי דחיפה לדפדפן (Web Push) =====
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  endpoint   text NOT NULL UNIQUE,
  p256dh     text NOT NULL,
  auth       text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_subscriptions FROM authenticated, anon;

CREATE OR REPLACE FUNCTION public.save_push_subscription(
  p_endpoint text, p256dh text, p_auth text, p_user_agent text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'אין משתמש מחובר';
  END IF;
  INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  VALUES (auth.uid(), p_endpoint, p256dh, p_auth, p_user_agent)
  ON CONFLICT (endpoint) DO UPDATE
    SET user_id = auth.uid(), p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth;
END $$;

CREATE OR REPLACE FUNCTION public.delete_push_subscription(p_endpoint text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.push_subscriptions
   WHERE endpoint = p_endpoint AND user_id = auth.uid();
END $$;

REVOKE ALL ON FUNCTION public.save_push_subscription(text, text, text, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.delete_push_subscription(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_push_subscription(text) TO authenticated;

-- ===== 8. העדפות התראה למשתמש =====
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS notifications_enabled boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.set_notifications_enabled(p_enabled boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.users SET notifications_enabled = p_enabled WHERE id = auth.uid();
END $$;

REVOKE ALL ON FUNCTION public.set_notifications_enabled(boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_notifications_enabled(boolean) TO authenticated;

-- ===== 9. כיבוד ההעדפה ביצירת התראות =====
CREATE OR REPLACE FUNCTION public.notify_users(
  p_user_ids uuid[],
  p_type     text,
  p_request  uuid,
  p_title    text,
  p_body     text DEFAULT NULL,
  p_data     jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.notifications (user_id, type, request_id, title, body, data)
  SELECT DISTINCT u.id, p_type, p_request, p_title, p_body, p_data
    FROM unnest(p_user_ids) AS ids(id)
    JOIN public.users u ON u.id = ids.id
   WHERE u.notifications_enabled IS NOT FALSE;
END $$;
