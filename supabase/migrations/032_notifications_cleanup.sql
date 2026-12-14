-- ניקוי התראות פעם בשבוע, וכיבוי אמיתי של התראות דפדפן.
--
-- 1. בכל יום שישי בחצות (שעון ישראל) נמחקות התראות נקראו, וכך נשמר שטח אחסון.
--    התראה שלא נקראה נמחקת רק אם עבר חודש מאז שנוצרה — כדי שלא תאבד התראה
--    שאף אחד עוד לא ראה.
-- 2. מתג ההתראות חל על התראות הדפדפן בלבד. תיבת הדואר ממשיכה לתעד הכול תמיד,
--    כדי שההיסטוריה תהיה שלמה.

-- ===== 1. תיבת הדואר תמיד מלאה =====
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
    JOIN public.users u ON u.id = ids.id;
END $$;

-- ===== 2. דחיפה לדפדפן נשלחת רק למי שהתראותיו דלוקות =====
CREATE OR REPLACE FUNCTION public.dispatch_push_notification()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, net, extensions
AS $$
DECLARE
  v_secret text;
  v_url    text;
  v_on     boolean;
BEGIN
  SELECT coalesce(notifications_enabled, true) INTO v_on
    FROM public.users WHERE id = NEW.user_id;
  IF v_on IS NOT TRUE THEN
    RETURN NULL; -- המשתמש כיבה התראות דפדפן
  END IF;

  SELECT value INTO v_secret FROM public.app_config WHERE key = 'push_secret';
  SELECT value INTO v_url    FROM public.app_config WHERE key = 'push_url';

  IF coalesce(v_secret, '') = '' OR coalesce(v_url, '') = '' THEN
    RETURN NULL;
  END IF;

  PERFORM net.http_post(
    url     := v_url,
    body    := jsonb_build_object(
                 'id', NEW.id, 'user_id', NEW.user_id,
                 'title', NEW.title, 'body', NEW.body),
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'x-push-secret', v_secret),
    timeout_milliseconds := 8000
  );

  RETURN NULL;
END $$;

-- ===== 3. ניקוי שבועי =====
CREATE OR REPLACE FUNCTION public.cleanup_notifications()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_read   integer;
  v_old    integer;
BEGIN
  -- כל התראה שנקראה — אינה נדרשת יותר
  DELETE FROM public.notifications WHERE read_at IS NOT NULL;
  GET DIAGNOSTICS v_read = ROW_COUNT;

  -- התראה שלא נקראה ונמצאת מעל חודש — גם היא מנוקה
  DELETE FROM public.notifications
   WHERE read_at IS NULL AND created_at < now() - interval '1 month';
  GET DIAGNOSTICS v_old = ROW_COUNT;

  RETURN v_read + v_old;
END $$;

REVOKE ALL ON FUNCTION public.cleanup_notifications() FROM public, anon, authenticated;

DO $$
BEGIN
  PERFORM cron.unschedule('maal-notifications-cleanup');
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- שישי 00:00 שעון ישראל (חמישי 21:00 UTC)
SELECT cron.schedule('maal-notifications-cleanup', '0 21 * * 4',
                     $$SELECT public.cleanup_notifications()$$);
