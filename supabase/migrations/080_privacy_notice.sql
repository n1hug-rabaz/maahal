-- 080: יידוע פרטיות — שמירת גרסת מדיניות שהמשתמש אישר
--
-- למה זה נדרש: הצגת הודעה אינה הוכחה שהיא נראתה. בלי תאריך וגרסה
-- אי אפשר להראות שהמשתמש יודע מה נשמר עליו. השדות נכתבים רק דרך
-- פונקציה שמוגבלת למשתמש עצמו — אין כתיבה ישירה מהדפדפן לטבלה.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS privacy_accepted_version text,
  ADD COLUMN IF NOT EXISTS privacy_accepted_at timestamptz;

COMMENT ON COLUMN public.users.privacy_accepted_version IS
  'הגרסה של מדיניות הפרטיות שהמשתמש אישר (ריק = טרם אישר)';
COMMENT ON COLUMN public.users.privacy_accepted_at IS
  'מתי אישר את המדיניות';

-- חתימת קבלה: רק המשתמש עצמו, ורק על השורה שלו
CREATE OR REPLACE FUNCTION public.accept_privacy(p_version text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'לא מחובר';
  END IF;
  IF coalesce(btrim(p_version), '') = '' THEN
    RAISE EXCEPTION 'גרסה חסרה';
  END IF;

  UPDATE public.users
     SET privacy_accepted_version = btrim(p_version),
         privacy_accepted_at = now()
   WHERE id = auth.uid();
END
$fn$;

REVOKE ALL ON FUNCTION public.accept_privacy(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.accept_privacy(text) TO authenticated;

-- נתון שנאסף בלי יידוע: זיהוי הדפדפן במנוי ההתראות.
-- מפסיקים לאסוף ומנקים את הקיים.
UPDATE public.push_subscriptions SET user_agent = NULL WHERE user_agent IS NOT NULL;

CREATE OR REPLACE FUNCTION public.save_push_subscription(
  p_endpoint text,
  p256dh text,
  p_auth text,
  p_user_agent text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'לא מחובר';
  END IF;

  INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  VALUES (auth.uid(), p_endpoint, p256dh, p_auth, NULL)
  ON CONFLICT (endpoint) DO UPDATE
     SET user_id = auth.uid(),
         p256dh = EXCLUDED.p256dh,
         auth = EXCLUDED.auth,
         user_agent = NULL;
END
$fn$;

REVOKE ALL ON FUNCTION public.save_push_subscription(text, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text, text, text, text) TO authenticated;
