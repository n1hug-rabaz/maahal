-- שליחת התראות דפדפן (Web Push) מהמסד אל הטלפון.
--
-- ברגע שנוצרת התראה, המסד קורא לנתיב שולח באפליקציה, וזה שולח דחיפה לכל
-- המכשירים שאישרו התראות — כך ההתראה מגיעה גם כשהדפדפן סגור.
-- הכתובת והסוד נשמרים בטבלת הגדרות שאינה נגישה מהדפדפן, ונקבעים פעם אחת
-- על ידי מגמת הרבנות.

CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE TABLE IF NOT EXISTS public.app_config (
  key   text PRIMARY KEY,
  value text NOT NULL
);

ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_config FROM authenticated, anon, public;

-- הגדרה חד־פעמית: כתובת השולח והסוד המשותף
CREATE OR REPLACE FUNCTION public.admin_set_push_config(p_url text, p_secret text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'אין הרשאה להגדיר התראות דפדפן';
  END IF;
  INSERT INTO public.app_config (key, value) VALUES ('push_url', p_url)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
  INSERT INTO public.app_config (key, value) VALUES ('push_secret', p_secret)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
END $$;

REVOKE ALL ON FUNCTION public.admin_set_push_config(text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_push_config(text, text) TO authenticated;

-- שליחה בכל התראה חדשה
CREATE OR REPLACE FUNCTION public.dispatch_push_notification()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, net, extensions
AS $$
DECLARE
  v_secret text;
  v_url    text;
BEGIN
  SELECT value INTO v_secret FROM public.app_config WHERE key = 'push_secret';
  SELECT value INTO v_url    FROM public.app_config WHERE key = 'push_url';

  IF coalesce(v_secret, '') = '' OR coalesce(v_url, '') = '' THEN
    RETURN NULL; -- דחיפה לא הוגדרה; ההתראה עצמה כבר נוצרה ונשמרה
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
