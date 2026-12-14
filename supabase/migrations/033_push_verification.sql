-- אימות רישום המכשיר, ושליחת התראת בדיקה אמיתית.
--
-- 1. my_push_subscription_count() — כמה מכשירים רשומים למשתמש. זו תשובה
--    אמיתית מהמסד, ולא מצב בדפדפן, כדי שהמשתמש יראה שהרישום קרה.
-- 2. send_test_notification() — יוצרת התראה אמיתית למשתמש, שאותה שולח אותו
--    מסלול דחיפה בדיוק כמו כל התראה אחרת.

CREATE OR REPLACE FUNCTION public.my_push_subscription_count()
RETURNS integer
LANGUAGE sql SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::int FROM public.push_subscriptions WHERE user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.send_test_notification()
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'אין משתמש מחובר';
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body)
  VALUES (auth.uid(), 'test', 'התראת בדיקה',
          'אם ההודעה הזו הגיעה למכשיר — ההתראות עובדות.')
  RETURNING id INTO v_id;

  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION public.my_push_subscription_count() FROM public, anon;
REVOKE ALL ON FUNCTION public.send_test_notification() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_push_subscription_count() TO authenticated;
GRANT EXECUTE ON FUNCTION public.send_test_notification() TO authenticated;
