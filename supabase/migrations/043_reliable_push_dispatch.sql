-- התראות שמגיעות באיחור.
--
-- הסיבה: הדחיפה נשלחה מ-trigger דרך pg_net, שהוא בקשת רשת חד-פעמית. אם
-- הבקשה נכשלה ( cold start של השרת, timeout, רשת) — היא לא נשלחה שוב, או
-- נשלחה שוב אחרי דקות, וההתראה הגיעה באיחור או בכלל לא.
--
-- התיקון: ההתראות נשלחות בתור מסודר.
--   1. לכל התראה נרשם מתי נשלחה (pushed_at).
--   2. כל דקה רצה משימה שמוצאת התראות שעוד לא נשלחו ושולחת אותן.
--   3. הטריגר הרגעי נשאר — כדי שההתראה תופיע מיד — אבל גם הוא רושם pushed_at,
--      כך שהמשימה לא תשלח אותה שוב.
--
-- התוצאה: התראה שלא נשלחה מחכה בתור ונשלחת בדקה הבאה, ולא הולכת לאיבוד.

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS pushed_at timestamptz;

-- אינדקס לשאילתת התור
CREATE INDEX IF NOT EXISTS notifications_pending_push_idx
  ON public.notifications (created_at)
  WHERE pushed_at IS NULL;

-- שליחת כל ההתראות שממתינות
CREATE OR REPLACE FUNCTION public.dispatch_pending_pushes(p_limit int DEFAULT 50)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url    text;
  v_secret text;
  r        record;
  v_count  int := 0;
BEGIN
  SELECT value INTO v_secret FROM public.app_config WHERE key = 'push_secret';
  SELECT value INTO v_url    FROM public.app_config WHERE key = 'push_url';
  IF coalesce(v_secret, '') = '' OR coalesce(v_url, '') = '' THEN
    RETURN 0;
  END IF;

  FOR r IN
    SELECT n.id, n.user_id, n.title, n.body
      FROM public.notifications n
      JOIN public.users u ON u.id = n.user_id
     WHERE n.pushed_at IS NULL
       AND coalesce(u.notifications_enabled, true) IS TRUE
     ORDER BY n.created_at
     LIMIT p_limit
  LOOP
    PERFORM net.http_post(
      url     := v_url,
      body    := jsonb_build_object('id', r.id, 'user_id', r.user_id,
                                    'title', r.title, 'body', r.body),
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'x-push-secret', v_secret),
      timeout_milliseconds := 8000
    );
    UPDATE public.notifications SET pushed_at = now() WHERE id = r.id;
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END $$;

REVOKE ALL ON FUNCTION public.dispatch_pending_pushes(int) FROM public, anon, authenticated;

-- הרצה כל דקה — התור מתרוקן, ושום התראה לא נשארת מאחור
SELECT cron.unschedule('maal-push-queue') FROM cron.job WHERE jobname = 'maal-push-queue';
SELECT cron.schedule('maal-push-queue', '* * * * *', $$SELECT public.dispatch_pending_pushes()$$);

-- הטריגר הרגעי מסמן pushed_at, כדי שלא תישלח פעמיים
CREATE OR REPLACE FUNCTION public.dispatch_push_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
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
    RETURN NULL;
  END IF;

  SELECT value INTO v_secret FROM public.app_config WHERE key = 'push_secret';
  SELECT value INTO v_url    FROM public.app_config WHERE key = 'push_url';
  IF coalesce(v_secret, '') = '' OR coalesce(v_url, '') = '' THEN
    RETURN NULL;
  END IF;

  PERFORM net.http_post(
    url     := v_url,
    body    := jsonb_build_object('id', NEW.id, 'user_id', NEW.user_id,
                                  'title', NEW.title, 'body', NEW.body),
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-push-secret', v_secret),
    timeout_milliseconds := 8000
  );

  UPDATE public.notifications SET pushed_at = now() WHERE id = NEW.id;
  RETURN NULL;
END $$;

NOTIFY pgrst, 'reload schema';
