-- 055: היסטוריית ניסיונות מבחן
--
-- 052 שמרה ניסיון אחד לכל מודול — ניסיון חוזר דרס את הקודם, ואי אפשר היה
-- לדעת כמה פעמים ניסה, אם הציון עלה, או מתי. שורה לכל ניסיון, והתוצאה
-- המוצגת נגזרת מה-view.

create table if not exists public.exam_attempts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  module_key  text not null,
  score       integer not null check (score between 0 and 100),
  passed      boolean not null default false,
  taken_at    timestamptz not null default now()
);

create index if not exists exam_attempts_user_idx on public.exam_attempts (user_id, module_key, taken_at desc);

alter table public.exam_attempts enable row level security;

drop policy if exists "exam attempts read own" on public.exam_attempts;
create policy "exam attempts read own" on public.exam_attempts
  for select to authenticated
  using (user_id = auth.uid() or public.is_division_admin_plus());

drop policy if exists "exam attempts insert own" on public.exam_attempts;
create policy "exam attempts insert own" on public.exam_attempts
  for insert to authenticated
  with check (user_id = auth.uid());

-- העברת הניסיון הקיים (האחרון מכל מודול) להיסטוריה
insert into public.exam_attempts (user_id, module_key, score, passed, taken_at)
select user_id, module_key, score, passed, taken_at
from public.learning_exam_results
on conflict do nothing;

-- התוצאה המוצגת — הניסיון האחרון לכל מודול
create or replace view public.exam_results_current
with (security_invoker = true) as
select distinct on (user_id, module_key)
  user_id, module_key, score, passed, taken_at
from public.exam_attempts
order by user_id, module_key, taken_at desc;
