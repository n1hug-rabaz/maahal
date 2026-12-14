-- 018_complete_password_change.sql
-- מסך "שינוי סיסמה" סימן must_change_password=false בכתיבה ישירה מהדפדפן
-- לטבלת users. מיגרציה 017 שללה כתיבה ישירה כזו (כל הכתיבה עוברת דרך
-- פונקציות SECURITY DEFINER), ולכן נוצרה כאן הפונקציה שחסרה.
--
-- בלי זה: משתמש שמחליף סיסמה היה נשאר עם must_change_password=true
-- ונתקע בלולאה של חזרה למסך שינוי הסיסמה.

CREATE OR REPLACE FUNCTION public.complete_password_change()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'אין הרשאה לבצע פעולה זו';
  END IF;

  -- כל משתמש מסמן רק את עצמו, ואין כאן שינוי של שום שדה אחר
  UPDATE public.users
     SET must_change_password = false,
         updated_at           = now()
   WHERE id = auth.uid();
END;
$$;

REVOKE ALL ON FUNCTION public.complete_password_change() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.complete_password_change() TO authenticated;
