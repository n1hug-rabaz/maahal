-- 057: הרשאת עדכון להתקדמות הלומדה
--
-- הקוד שומר התקדמות ב-upsert עם on_conflict. כשיש כבר שורה, ה-upsert
-- הופך ל-UPDATE — ול-052 יש policy ל-insert בלבד. התוצאה: 403 שקט
-- וההתקדמות לא נשמרה כלל.
--
-- אותה הרשאה נדרשת גם לכתיבת ציון (exam_attempts).

drop policy if exists "learning progress update own" on public.learning_progress;
create policy "learning progress update own" on public.learning_progress
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update on public.exam_attempts to authenticated;
grant select on public.exam_results_current to authenticated;
grant select, insert, update on public.courses to authenticated;
