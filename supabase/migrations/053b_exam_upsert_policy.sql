-- 053: עדכון תוצאת מבחן קיימת (ניסיון חוזר)
--
-- 052 יצרה policy ל-insert בלבד. ניסיון חוזר חייב לעדכן את השורה הקיימת,
-- ולכן נדרשת גם policy ל-update — אחרת ה-upsert נכשל בשקט והציון לא נשמר.

drop policy if exists "learning exam update own" on public.learning_exam_results;
create policy "learning exam update own" on public.learning_exam_results
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
