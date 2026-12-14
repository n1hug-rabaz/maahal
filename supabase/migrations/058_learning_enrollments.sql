-- 058: מצב לימוד לכל לומד–לומדה
--
-- learning_progress מחזיק עובדות (פרק הושלם ומתי). אין בו מקום ל"התחיל
-- ולא סיים". הטבלה הזו מחזיקה מצב: שורה אחת לכל משתמש לכל לומדה.
-- המצב והעובדות נפרדים — הדוח נגזר מהם ולא מנחש.

create table if not exists public.learning_enrollments (
  user_id        uuid not null references public.users(id) on delete cascade,
  module_key     text not null,
  started_at     timestamptz not null default now(),
  last_seen_at   timestamptz not null default now(),
  last_unit_id   integer,
  last_screen_idx integer,
  completed_at   timestamptz,
  status         text not null default 'in_progress'
                 check (status in ('in_progress', 'completed')),
  primary key (user_id, module_key)
);

create index if not exists learning_enrollments_module_idx
  on public.learning_enrollments (module_key, status);

alter table public.learning_enrollments enable row level security;

drop policy if exists "enrollments read own" on public.learning_enrollments;
create policy "enrollments read own" on public.learning_enrollments
  for select to authenticated
  using (user_id = auth.uid() or public.is_division_admin_plus());

drop policy if exists "enrollments insert own" on public.learning_enrollments;
create policy "enrollments insert own" on public.learning_enrollments
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "enrollments update own" on public.learning_enrollments;
create policy "enrollments update own" on public.learning_enrollments
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update on public.learning_enrollments to authenticated;

-- סגירה אוטומטית של הרישום: כשכל פרקי הלומדה הושלמו, completed_at נכתב
-- במסד. הדפדפן לא יכול לשכוח לשלוח את זה, ואי אפשר לזייף השלמה.
create or replace function public.close_enrollment_on_progress()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  required_chapters integer;
  done_chapters     integer;
begin
  select chapters into required_chapters from public.courses where key = new.module_key;

  select count(*) into done_chapters
  from public.learning_progress
  where user_id = new.user_id and module_key = new.module_key;

  if required_chapters is not null and required_chapters > 0 and done_chapters >= required_chapters then
    update public.learning_enrollments
       set completed_at = coalesce(completed_at, now()),
           status       = 'completed',
           last_seen_at = now()
     where user_id = new.user_id and module_key = new.module_key;
  end if;

  return new;
end;
$$;

drop trigger if exists close_enrollment_trg on public.learning_progress;
create trigger close_enrollment_trg
  after insert on public.learning_progress
  for each row execute function public.close_enrollment_on_progress();

-- השלמת נתוני עבר: כל מי שיש לו התקדמות נחשב נרשם
insert into public.learning_enrollments (user_id, module_key, started_at, last_seen_at, completed_at, status)
select
  p.user_id,
  p.module_key,
  min(p.completed_at),
  max(p.completed_at),
  case
    when count(*) >= coalesce((select chapters from public.courses c where c.key = p.module_key), 999)
    then max(p.completed_at) else null
  end,
  case
    when count(*) >= coalesce((select chapters from public.courses c where c.key = p.module_key), 999)
    then 'completed' else 'in_progress'
  end
from public.learning_progress p
group by p.user_id, p.module_key
on conflict (user_id, module_key) do nothing;
