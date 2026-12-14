-- 054: טבלת לומדות — המסד יודע מה קיים, כמה פרקים ובן כמה שאלות המבחן
--
-- עד היום מספר הפרקים של לומדה היה קיים רק בקוד. כשהמודול התקצר מ-10 פרקים
-- ל-1, המסד המשיך לשמור 10 שורות והעיגול הראה 1000%. מקור אמת אחד לספירה.

create table if not exists public.courses (
  key             text primary key,              -- 'sadap'
  title           text not null,
  chapters        integer not null check (chapters >= 0),
  exam_questions  integer not null default 0 check (exam_questions >= 0),
  pass_score      integer not null default 80 check (pass_score between 0 and 100),
  is_published    boolean not null default false,
  created_at      timestamptz not null default now()
);

alter table public.courses enable row level security;

drop policy if exists "courses read" on public.courses;
create policy "courses read" on public.courses
  for select to authenticated using (true);

drop policy if exists "courses write admin" on public.courses;
create policy "courses write admin" on public.courses
  for all to authenticated
  using (public.is_division_admin_plus())
  with check (public.is_division_admin_plus());

insert into public.courses (key, title, chapters, exam_questions, pass_score, is_published) values
  ('sadap',      'סד״פ טיפול בחלל', 8, 17, 80, true),
  ('nohal-krav', 'נוהל קרב',         0,  0, 80, false),
  ('yahalom',    'יהלו״ם',           0,  0, 80, false),
  ('srika',      'סריקה',            0,  0, 80, false),
  ('yasar',      'יס״ר',             0,  0, 80, false),
  ('exam',       'מבחן מסכם',        0,  0, 80, false)
on conflict (key) do update set
  title = excluded.title,
  chapters = excluded.chapters,
  exam_questions = excluded.exam_questions,
  pass_score = excluded.pass_score,
  is_published = excluded.is_published;
