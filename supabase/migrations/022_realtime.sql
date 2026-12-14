-- 022_realtime.sql
-- עדכון בזמן אמת בכל המסכים.
--
-- שני חלקים:
--
-- 1) פרסום הטבלאות ב-supabase_realtime, כדי ששינוי בהן יגיע לדפדפנים
--    המחוברים בלי שירעננו. שלוש הטבלאות שמשתנות במערכת: soldiers,
--    users, training_requests.
--
-- 2) טבלת soldiers נפתחת לקריאה לכל משתמש מחובר.
--    למה: Realtime מעביר התראה רק על שורה שהמשתמש רשאי לקרוא. חייל מגמה
--    רואה את מסך חיילי המגמה דרך soldiers_roster, אבל המדיניות הקודמת
--    התירה לו לקרוא רק את השורה של עצמו — ולכן הוא לא היה מקבל התראה
--    כשחייל אחר נוסף או השתנה.
--    מה שיש בטבלה הזו: מזהים אטומים, דרגה, קישור למפקד ותמונות — בלי
--    שמות, מספרים אישיים או טלפונים. אלה יושבים ב-users ונשארים מוגנים
--    באותן מדיניויות בדיוק. כלומר: אין כאן חשיפה של מידע אישי.

-- ============================================================
-- 1) פרסום ב-realtime
-- ============================================================
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['soldiers', 'users', 'training_requests']
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
      RAISE NOTICE 'פורסם ב-realtime: %', t;
    END IF;
  END LOOP;
END;
$$;

-- ============================================================
-- 2) קריאת טבלת החיילים — לכל מחובר (מבנה בלבד, בלי פרטים אישיים)
-- ============================================================
DROP POLICY IF EXISTS "Staff can view soldiers" ON public.soldiers;
DROP POLICY IF EXISTS "Soldiers can view own record" ON public.soldiers;
DROP POLICY IF EXISTS "Authenticated can view soldiers" ON public.soldiers;

CREATE POLICY "Authenticated can view soldiers"
  ON public.soldiers FOR SELECT
  TO authenticated
  USING (true);
