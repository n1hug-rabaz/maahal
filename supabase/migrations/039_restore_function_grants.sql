-- שחזור הרשאות ההרצה לפונקציות שהאפליקציה קוראת.
--
-- התקלה: מפקד המגמה קיבל "permission denied for function approve_training"
-- בעת אישור ושיבוץ. הסיבה: הרצת פונקציה דורשת הרשאת EXECUTE ל-role של
-- המשתמש, וההרשאה הזו נשמטה בדרך.
--
-- התיקון: מחזירים הרשאת הרצה לכל הפונקציות ל-authenticated, ואז חוסמים
-- מחדש את הפונקציות הפנימיות שאינן מיועדות לקריאה ישירה מלקוח. פונקציות
-- SECURITY DEFINER ממשיכות לקרוא אותן כ-Proprietor, ולכן הן ממשיכות לעבוד.

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- פנימיות: נקראות רק מתוך פונקציות אחרות או טריגרים
REVOKE ALL ON FUNCTION public.notify_users(uuid[], text, uuid, text, text, jsonb) FROM authenticated, anon;
REVOKE ALL ON FUNCTION public.assignments_silent() FROM authenticated, anon;
REVOKE ALL ON FUNCTION public.prev_assignees() FROM authenticated, anon;
REVOKE ALL ON FUNCTION public.dispatch_push_notification() FROM authenticated, anon;
REVOKE ALL ON FUNCTION public.notify_training_request_event() FROM authenticated, anon;
REVOKE ALL ON FUNCTION public.notify_assignment_event() FROM authenticated, anon;
