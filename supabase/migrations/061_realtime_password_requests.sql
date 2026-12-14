-- 061: פרסום password_reset_requests ב-realtime
--
-- כל טבלה שמוצגת במסך עם עדכון חי חייבת להיות ב-publication, אחרת
-- ה-WebSocket לא מקבל עליה אירועים והמסך נשאר קפוא עד רענון ידני.
-- זו הסיבה שתור איפוסי הסיסמה לא התעדכן.

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'password_reset_requests'
  ) then
    alter publication supabase_realtime add table public.password_reset_requests;
  end if;
end $$;
