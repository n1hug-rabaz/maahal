-- 053: כל משתמש יכול לקרוא את השורה של עצמו
-- בלי המדיניות הזו ה-middleware והלקוח מקבלים מערך ריק מטבלת users,
-- ולכן role/military_role נופלים לברירת מחדל ('משתמש').

drop policy if exists "users read own row" on public.users;
create policy "users read own row" on public.users
  for select to authenticated
  using (id = auth.uid());
