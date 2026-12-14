-- התראות חוזרות על אותו מכשיר: אותו טלפון נרשם יותר מפעם אחת.
--
-- הסיבה: מיגרציה 034 זיהתה מכשיר לפי ה-user agent המלא. כשהמכשיר מתעדכן
-- (למשל iOS 17 → iOS 18, או Safari מול האפליקציה המותקנת) מחרוזת ה-UA משתנה,
-- נוצר רישום נוסף — וכל התראה נשלחת פעמיים לאותו טלפון.
--
-- התיקון: מזהים מכשיר לפי הפלטפורמה (iPhone / iPad / Android / מחשב), לא לפי
-- הגרסה. לכל משתמש נשאר רישום אחד לכל פלטפורמה — החדש ביותר.

-- 1. פונקציית עזר: סוג המכשיר מתוך ה-user agent
CREATE OR REPLACE FUNCTION public.push_platform(p_user_agent text)
RETURNS text
LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_user_agent IS NULL THEN 'unknown'
    WHEN p_user_agent ILIKE '%iphone%' OR p_user_agent ILIKE '%ipod%' THEN 'ios'
    WHEN p_user_agent ILIKE '%ipad%' THEN 'ipados'
    WHEN p_user_agent ILIKE '%android%' THEN 'android'
    WHEN p_user_agent ILIKE '%windows%' OR p_user_agent ILIKE '%macintosh%'
      OR p_user_agent ILIKE '%linux%' THEN 'desktop'
    ELSE 'other'
  END
$$;

-- 2. ניקוי כפילויות קיימות — נשארת הרשומה החדשה ביותר לכל משתמש ופלטפורמה
DELETE FROM public.push_subscriptions s
USING public.push_subscriptions t
WHERE s.user_id = t.user_id
  AND public.push_platform(s.user_agent) = public.push_platform(t.user_agent)
  AND s.created_at < t.created_at;

-- 3. רישום חדש מחליף רישומים קודמים של אותה פלטפורמה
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

  -- מכשיר אחד מקבל התראה אחת: מסירים רישומים קודמים של אותה פלטפורמה
  DELETE FROM public.push_subscriptions s
  WHERE s.user_id = auth.uid()
    AND s.endpoint <> p_endpoint
    AND public.push_platform(s.user_agent) = public.push_platform(p_user_agent);

  INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  VALUES (auth.uid(), p_endpoint, p256dh, p_auth, p_user_agent)
  ON CONFLICT (endpoint) DO UPDATE
    SET user_id = auth.uid(),
        p256dh = EXCLUDED.p256dh,
        auth = EXCLUDED.auth,
        user_agent = COALESCE(EXCLUDED.user_agent, public.push_subscriptions.user_agent);
END $$;

REVOKE ALL ON FUNCTION public.save_push_subscription(text, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text, text, text, text) TO authenticated;
