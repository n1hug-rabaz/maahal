-- 072_notifications_integrity.sql
--
-- שלושה תיקונים שנמצאו בבדיקת מערך ההתראות:
--
-- 1. notify_users חייב לכתוב תמיד לתיבת הדואר. מתג "התראות" חל על דחיפה
--    לדפדפן בלבד — מי שכיבה אותו עדיין אמור לראות את ההיסטוריה שלו.
--    בפועל: עם המתג כבוי לא נכתבה שום שורה, כלומר התראה נעלמה כליל.
--
-- 2. טריגר הדחיפה מוגדר AFTER INSERT — הוא לא יכול לבטל כתיבה, אבל
--    מיושם מחדש כאן כדי להיות בטוחים שאין גרסה קודמת שתופסת מקום.
--
-- 3. שלושת התזמונים נרשמים מחדש באופן אידמפוטנטי: תזכורת יומית,
--    בקשות תקועות, וניקוי שבועי בשישי 00:00 שעון ישראל.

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
    JOIN public.users u ON u.id = ids.id
   WHERE u.id IS NOT NULL;
END $$;

-- ===== 2. דחיפה — AFTER INSERT, לא חוסמת כתיבה =====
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
    RETURN NULL; -- המשתמש כיבה התראות דפדפן; התיבה נשארת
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

DROP TRIGGER IF EXISTS notifications_dispatch_push ON public.notifications;
CREATE TRIGGER notifications_dispatch_push
  AFTER INSERT ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.dispatch_push_notification();

-- ===== 3. תזמונים — רישום מחדש =====
DO $$
BEGIN
  PERFORM cron.unschedule('maal-notifications-cleanup');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  PERFORM cron.unschedule('maal-training-reminders');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  PERFORM cron.unschedule('maal-stale-requests');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- ניקוי: שישי 00:00 שעון ישראל (חמישי 21:00 UTC)
SELECT cron.schedule('maal-notifications-cleanup', '0 21 * * 4',
                     $$SELECT public.cleanup_notifications()$$);

-- תזכורת לאימון מחר — 18:00 שעון ישראל
SELECT cron.schedule('maal-training-reminders', '0 15 * * *',
                     $$SELECT public.notify_upcoming_trainings()$$);

-- בקשות שממתינות מעל 24 שעות — 10:00 שעון ישראל
SELECT cron.schedule('maal-stale-requests', '0 7 * * *',
                     $$SELECT public.notify_stale_requests()$$);
