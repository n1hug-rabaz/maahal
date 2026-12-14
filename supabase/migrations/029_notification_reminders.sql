-- תזכורות מתוזמנות.
--
-- 1. יום לפני האימון — למזמין ולכל המשובצים, כדי שאף אחד לא "ישכח מהאימון".
-- 2. בקשה שממתינה מעל 24 שעות — תזכורת למגמת הרבנות ולמפקד המגמה.
--
-- התזכורות נוצרות באותה דרך כמו שאר ההתראות, ולכן גם נשלחות לדפדפן.

CREATE EXTENSION IF NOT EXISTS pg_cron;

-- ===== 1. תזכורת יום לפני האימון =====
CREATE OR REPLACE FUNCTION public.notify_upcoming_trainings()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r      record;
  v_tom  date := (now() AT TIME ZONE 'Asia/Jerusalem')::date + 1;
  v_sent integer := 0;
BEGIN
  FOR r IN
    SELECT tr.id, tr.user_id, to_char(v_tom, 'DD/MM/YYYY') AS label
      FROM public.training_requests tr
     WHERE tr.status = 'approved'
       AND EXISTS (
         SELECT 1 FROM jsonb_array_elements(coalesce(tr.request_data -> 'times', '[]'::jsonb)) t
          WHERE (t ->> 'date')::date = v_tom
       )
       AND NOT EXISTS (
         SELECT 1 FROM public.notifications n
          WHERE n.request_id = tr.id AND n.type = 'training_reminder'
       )
  LOOP
    PERFORM public.notify_users(
      ARRAY[r.user_id] || public.assigned_user_ids(r.id),
      'training_reminder', r.id,
      'תזכורת: האימון מחר',
      'האימון ל-' || r.label || ' מתקיים מחר. פרטי הקצין והחונך המוביל בכרטיס האימון.',
      jsonb_build_object('date', to_char(v_tom, 'YYYY-MM-DD')));
    v_sent := v_sent + 1;
  END LOOP;

  RETURN v_sent;
END $$;

-- ===== 2. תזכורת על בקשה שממתינה =====
CREATE OR REPLACE FUNCTION public.notify_stale_requests()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r      record;
  v_sent integer := 0;
BEGIN
  FOR r IN
    SELECT tr.id,
           to_char(coalesce(tr.submitted_at, tr.created_at) AT TIME ZONE 'Asia/Jerusalem', 'DD/MM/YYYY') AS label
      FROM public.training_requests tr
     WHERE tr.status = 'pending'
       AND coalesce(tr.submitted_at, tr.created_at) < now() - interval '24 hours'
       AND NOT EXISTS (
         SELECT 1 FROM public.notifications n
          WHERE n.request_id = tr.id
            AND n.type = 'request_stale'
            AND n.created_at > now() - interval '20 hours'
       )
  LOOP
    PERFORM public.notify_users(
      public.staff_user_ids(),
      'request_stale', r.id,
      'בקשה ממתינה לאישור',
      'בקשת אימון מ-' || r.label || ' ממתינה לאישור ושיבוץ מעל 24 שעות.',
      jsonb_build_object('requestId', r.id));
    v_sent := v_sent + 1;
  END LOOP;

  RETURN v_sent;
END $$;

REVOKE ALL ON FUNCTION public.notify_upcoming_trainings() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_stale_requests() FROM public, anon, authenticated;

-- ===== 3. תזמון =====
DO $$
BEGIN
  PERFORM cron.unschedule('maal-training-reminders');
EXCEPTION WHEN OTHERS THEN
  NULL; -- לא היה מתוזמן
END $$;

DO $$
BEGIN
  PERFORM cron.unschedule('maal-stale-requests');
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- 18:00 שעון ישראל — ההתראה מגיעה בערב שלפני האימון
SELECT cron.schedule('maal-training-reminders', '0 15 * * *',
                     $$SELECT public.notify_upcoming_trainings()$$);

-- 10:00 שעון ישראל — תזכורת בוקר על בקשות שממתינות
SELECT cron.schedule('maal-stale-requests', '0 7 * * *',
                     $$SELECT public.notify_stale_requests()$$);
