-- 017_harden_rls.sql
-- סגירת שני חורים אבטחה אמיתיים שהתגלו בבדיקת ההרשאות:
--
-- 1) מפתח ה-anon (שנשלח לדפדפן של כל מבקר) קרא את *כל* טבלת users —
--    שמות, מספרים אישיים, טלפונים ותפקידים. הסיבה: מדיניות לא מוכרת
--    שקיימת ב-DB החי ולא במיגרציות. כאן מוסרות כל המדיניויות שאינן
--    ברשימה המפורשת, כדי שהמצב יהיה ידוע ולא יסתמך על היסטוריה.
--
-- 2) "Users can update themselves" אפשרה לכל משתמש מחובר לשנות לעצמו
--    את עמודת ה-role דרך ה-REST — הסלמת הרשאות ל-super_admin.
--    האפליקציה לא משתמשת במדיניות הזו כלל, ולכן היא נמחקת.
--
-- בנוסף: כל הכתיבה לטבלאות האלה עוברת דרך פונקציות SECURITY DEFINER,
-- ולכן אין שום סיבה ש-'authenticated' יחזיק הרשאות כתיבה ישירות.

-- ============================================================
-- 1) הסרת מדיניויות שאינן מוכרות
-- ============================================================
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT tablename, policyname
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('users', 'soldiers', 'training_requests')
      AND NOT (
        -- users: לקרוא את עצמו, ולקרוא את כולם כמפקד מגמה ומעלה
        (tablename = 'users' AND policyname IN (
          'Users can see themselves',
          'Division admins can view all users'
        ))
        -- soldiers: צוות קורא הכל, מפקד מגמה ומעלה כותב, חייל רואה את עצמו
        OR (tablename = 'soldiers' AND policyname IN (
          'Staff can view soldiers',
          'Division admins manage soldiers',
          'Soldiers can view own record'
        ))
        -- training_requests: בקשות של עצמו + צוות רואה הכל
        OR (tablename = 'training_requests' AND policyname IN (
          'Users can view their own requests',
          'Users can insert their own requests',
          'Users can update their own draft requests',
          'Staff can view all requests'
        ))
      )
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
    RAISE NOTICE 'הוסרה מדיניות לא מוכרת: % על %', r.policyname, r.tablename;
  END LOOP;
END;
$$;

-- ============================================================
-- 2) RLS מופעל על כל הטבלאות הרגישות
-- ============================================================
ALTER TABLE public.users             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soldiers          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_requests ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 3) anon לא נוגע בטבלאות האלה בכלל
--    (מפתח ה-anon גלוי לכל בדפדפן — אין לו מה לחפש כאן)
-- ============================================================
REVOKE ALL ON public.users             FROM anon;
REVOKE ALL ON public.soldiers          FROM anon;
REVOKE ALL ON public.training_requests FROM anon;

-- ============================================================
-- 4) אין כתיבה ישירה מהדפדפן — רק דרך הפונקציות המאובטחות
--    (הן SECURITY DEFINER ולכן ממשיכות לעבוד כרגיל)
--    training_requests נשאר עם INSERT — משתמש מגיש בקשה מהדפדפן.
-- ============================================================
REVOKE INSERT, UPDATE, DELETE ON public.users    FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.soldiers FROM authenticated;

-- הקריאה נשארת, ומפוקחת ע"י ה-RLS בלבד
GRANT SELECT ON public.users    TO authenticated;
GRANT SELECT ON public.soldiers TO authenticated;
