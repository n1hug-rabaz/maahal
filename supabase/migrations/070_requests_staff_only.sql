-- 070: בקשת אימון — רק לצוות
--
-- עד כה כל משתמש מחובר יכול היה לפתוח בקשת אימון. מעכשיו רק קצין,
-- מפקד מגמה ומגמת הרבנות מזמינים אימון — והם מזמינים אותו גם עבור
-- מי שאין לו גישה לאפליקציה (השם והטלפון נשמרים ב-request_data).
--
-- האכיפה כאן ולא רק במסך: גם אם מישהו יקרא ל-API ישירות, המסד ידחה.

drop policy if exists "Users can insert their own requests" on public.training_requests;
drop policy if exists "Staff can insert training requests" on public.training_requests;

create policy "Staff can insert training requests"
  on public.training_requests for insert
  to authenticated
  with check (auth.uid() = user_id and public.is_staff());
