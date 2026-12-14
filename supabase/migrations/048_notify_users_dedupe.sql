-- הגנת כפילות ב-notify_users — הסופית.
--
-- מה שהתברר היום: ההתראות לא הגיעו כי הדגל notifications_enabled של חלק
-- מהמשתמשים היה כבוי, לא בגלל הקוד. אבל בדיקה חוזרת הראתה שלפעמים נוצרות
-- שתי התראות זהות לאותו אירוע, ולכן ההגנה חוזרת — הפעם כשכבת ביטחון אחרונה,
-- כי המקור כבר יחיד (טריגר השיבוץ).

CREATE OR REPLACE FUNCTION public.notify_users(
  p_user_ids uuid[],
  p_type     text,
  p_request  uuid,
  p_title    text,
  p_body     text DEFAULT NULL,
  p_data     jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.notifications (user_id, type, request_id, title, body, data)
  SELECT DISTINCT u.id, p_type, p_request, p_title, p_body, p_data
    FROM unnest(p_user_ids) AS ids(id)
    JOIN public.users u ON u.id = ids.id
   WHERE coalesce(u.notifications_enabled, true) IS TRUE
     -- אותו אירוע לא מייצר התראה שנייה בתוך דקה
     AND NOT EXISTS (
       SELECT 1 FROM public.notifications n
        WHERE n.user_id = u.id
          AND n.type = p_type
          AND n.title = p_title
          AND n.request_id IS NOT DISTINCT FROM p_request
          AND n.created_at > now() - interval '60 seconds'
     );
END $$;

REVOKE ALL ON FUNCTION public.notify_users(uuid[], text, uuid, text, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_users(uuid[], text, uuid, text, text, jsonb) TO service_role;

NOTIFY pgrst, 'reload schema';
