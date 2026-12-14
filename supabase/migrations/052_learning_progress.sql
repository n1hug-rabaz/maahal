-- 052: התקדמות בלומדות וציון מבחן סופי
--
-- ההתקדמות נשמרת בשרת, לא במכשיר: לומד שמתחיל בטלפון וממשיך במחשב
-- חייב להמשיך מאותה נקודה, ומפקד צריך לראות מי סיים.

create table if not exists public.learning_progress (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.users(id) on delete cascade,
  module_key   text not null,              -- 'sadap'
  unit_id      integer not null,           -- 1..10
  completed_at timestamptz not null default now(),
  unique (user_id, module_key, unit_id)
);

create table if not exists public.learning_exam_results (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.users(id) on delete cascade,
  module_key   text not null,
  score        integer not null check (score between 0 and 100),
  passed       boolean not null default false,
  taken_at     timestamptz not null default now(),
  unique (user_id, module_key)
);

create index if not exists learning_progress_user_idx on public.learning_progress (user_id, module_key);
create index if not exists learning_exam_user_idx     on public.learning_exam_results (user_id, module_key);

alter table public.learning_progress     enable row level security;
alter table public.learning_exam_results enable row level security;

-- כל משתמש רואה את ההתקדמות שלו; מפקד ומעלה רואים את כולם
drop policy if exists "learning progress read own" on public.learning_progress;
create policy "learning progress read own" on public.learning_progress
  for select to authenticated
  using (user_id = auth.uid() or public.is_division_admin_plus());

drop policy if exists "learning progress insert own" on public.learning_progress;
create policy "learning progress insert own" on public.learning_progress
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "learning exam read own" on public.learning_exam_results;
create policy "learning exam read own" on public.learning_exam_results
  for select to authenticated
  using (user_id = auth.uid() or public.is_division_admin_plus());

drop policy if exists "learning exam insert own" on public.learning_exam_results;
create policy "learning exam insert own" on public.learning_exam_results
  for insert to authenticated
  with check (user_id = auth.uid());

comment on table public.learning_progress     is 'יחידות שהושלמו בלומדות';
comment on table public.learning_exam_results is 'ציון המבחן הסופי — מוצג רק לאחר שהושלם';
