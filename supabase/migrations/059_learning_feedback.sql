-- 059: דירוג לומדה — חמישה כוכבים
--
-- הלומדה רשות, לא חובה. המדד שמעניין הוא כמה בחרו לעשות אותה, והדירוג
-- אומר אם היא הייתה שווה את הזמן. שורה אחת לכל משתמש לכל לומדה.

create table if not exists public.learning_feedback (
  user_id     uuid not null references public.users(id) on delete cascade,
  module_key  text not null,
  rating      integer not null check (rating between 1 and 5),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, module_key)
);

create index if not exists learning_feedback_module_idx
  on public.learning_feedback (module_key, rating);

alter table public.learning_feedback enable row level security;

drop policy if exists "feedback read" on public.learning_feedback;
create policy "feedback read" on public.learning_feedback
  for select to authenticated
  using (user_id = auth.uid() or public.is_division_admin_plus());

drop policy if exists "feedback write own" on public.learning_feedback;
create policy "feedback write own" on public.learning_feedback
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update on public.learning_feedback to authenticated;
