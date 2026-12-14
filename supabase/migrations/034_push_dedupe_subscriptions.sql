-- התראות כפולות: מכשיר אחד קיבל את אותה התראה פעמיים.
--
-- הסיבה: כל רישום דחיפה חדש (למשל אחרי התקנה מחדש של האפליקציה) יצר רשומה
-- נוספת לאותו מכשיר. הדפדפן שולח את אותה התראה לשני ה-endpoints, והמשתמש
-- מקבל אותה פעמיים.
--
-- התיקון: מכשיר אחד = רשומה אחת. הרישום החדש מחליף רישומים קודמים של אותו
-- דפדפן ומערכת (לפי ה-user agent).

-- 1. ניקוי כפילויות קיימות — נשארת הרשומה החדשה ביותר
DELETE FROM public.push_subscriptions s
USING public.push_subscriptions t
WHERE s.user_id = t.user_id
  AND s.user_agent IS NOT NULL
  AND s.user_agent = t.user_agent
  AND s.created_at < t.created_at;

-- 2. רישום דחיפה מחליף רישום קודם של אותו מכשיר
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

  -- מכשיר אחד מקבל התראה אחת: מסירים רישום קודם של אותו דפדפן ומערכת
  IF p_user_agent IS NOT NULL THEN
    DELETE FROM public.push_subscriptions s
    WHERE s.user_id = auth.uid()
      AND s.endpoint <> p_endpoint
      AND s.user_agent = p_user_agent;
  END IF;

  INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  VALUES (auth.uid(), p_endpoint, p256dh, p_auth, p_user_agent)
  ON CONFLICT (endpoint) DO UPDATE
    SET user_id = auth.uid(),
        p256dh = EXCLUDED.p256dh,
        auth = EXCLUDED.auth,
        user_agent = COALESCE(EXCLUDED.user_agent, public.push_subscriptions.user_agent);
END $$;

REVOKE ALL ON FUNCTION public.save_push_subscription(text, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text, text, text, text) TO authenticated
