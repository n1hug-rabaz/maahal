-- 056: נקודת המשך
--
-- המסד ידע מה הושלם, לא מה בתהליך. לומד שנסגר באמצע פרק חוזר לתחילתו.
-- שתי עמודות מפורשות: מתי התחיל, ואיפה עצר.

alter table public.learning_progress
  add column if not exists started_at     timestamptz not null default now(),
  add column if not exists last_unit_id   integer,
  add column if not exists last_screen_idx integer;

comment on column public.learning_progress.started_at      is 'מתי הלומד התחיל את הפרק';
comment on column public.learning_progress.last_unit_id    is 'הפרק האחרון שנפתח — להמשך מהמקום';
comment on column public.learning_progress.last_screen_idx is 'המסך האחרון בתוך הפרק';
