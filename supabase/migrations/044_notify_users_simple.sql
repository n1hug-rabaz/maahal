-- notify_users בגרסה פשוטה ובטוחה.
--
-- מה שהיה שבור: הפונקציה כללה הגנת זמן (60 שניות) שנוספה כדי למנוע התראה
-- כפולה. מאז מיגרציה 038 יש מקור אחד להתראות שיבוץ, ולכן ההגנה הזו מיותרת —
-- והיא זו שמונעת כעת התראות שיבוץ מלהגיע בכלל.
--
-- הגרסה הזו עושה דבר אחד: מכניסה התראה לכל משתמש שהתראותיו דלוקות.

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
   WHERE coalesce(u.notifications_enabled, true) IS TRUE;
END $$;

REVOKE ALL ON FUNCTION public.notify_users(uuid[], text, uuid, text, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_users(uuid[], text, uuid, text, text, jsonb) TO service_role;

NOTIFY pgrst, 'reload schema';
