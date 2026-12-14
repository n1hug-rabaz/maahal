-- התראות כפולות: אותו אירוע יצר שתי שורות ב-notifications, ולכן נשלחו שתי דחיפות.
--
-- הסיבה: notify_users נקראת פעם אחת לכל שורת שיבוץ, ו-SELECT DISTINCT מסיר
-- כפילות רק בתוך קריאה אחת. כשהשיבוץ נכתב בשני שלבים (למשל קצין בנפרד
-- וחונך בנפרד), נוצרו שתי התראות לאותו אירוע.
--
-- התיקון: הגנת זמן בתוך notify_users — אותו משתמש, אותו סוג, אותה כותרת ואותו
-- אירוע לא ייצרו התראה נוספת בתוך דקה. אירועים חוזרים באמת (שיבוץ מחדש אחרי
-- הסרה) עדיין ייצרו התראה, כי הם קורים אחרי יותר מדקה.

-- 1. ניקוי כפילויות קיימות — נשארת ההתראה המוקדמת של כל אירוע
DELETE FROM public.notifications n
USING public.notifications k
WHERE n.user_id = k.user_id
  AND n.type = k.type
  AND n.title = k.title
  AND n.request_id IS NOT DISTINCT FROM k.request_id
  AND n.created_at > k.created_at
  AND n.created_at < k.created_at + interval '60 seconds';

-- 2. הגנת כפילות בתוך notify_users
CREATE OR REPLACE FUNCTION public.notify_users(
  p_user_ids uuid[],
  p_type     text,
  p_request  uuid,
  p_title    text,
  p_body     text DEFAULT NULL,
  p_data     jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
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
   WHERE u.notifications_enabled IS NOT FALSE
     -- אותו אירוע לא מייצר התראה שנייה בתוך דקה
     AND NOT EXISTS (
       SELECT 1
         FROM public.notifications n
        WHERE n.user_id = u.id
          AND n.type = p_type
          AND n.title = p_title
          AND n.request_id IS NOT DISTINCT FROM p_request
          AND n.created_at > now() - interval '60 seconds'
     );
END $$;

REVOKE ALL ON FUNCTION public.notify_users(uuid[], text, uuid, text, text, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.notify_users(uuid[], text, uuid, text, text, jsonb) TO authenticated
