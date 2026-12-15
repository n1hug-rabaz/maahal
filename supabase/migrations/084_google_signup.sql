-- 084: הרשמה והתחברות עם Google
--
-- שני מסלולים:
--   · חייל / משתמש רגיל — נרשם בעצמו ונכנס מיד בתפקיד user.
--   · קצין (admin) או חונך (instructor) — מגיש בקשה. מפקד המגמה או מגמת
--     הרבנות מאשרים, ורק אז נוצר הפרופיל. עד אז אין לו גישה לשום נתון,
--     כי current_role() מחזיר 'anon' למי שאין לו שורה ב-public.users.
--
-- ההתחברות עצמה היא של Supabase Auth (ספק google). כאן רק יצירת הפרופיל
-- והבקשות. כל הכתיבה עוברת דרך פונקציות SECURITY DEFINER — אין למשתמש
-- הרשאת כתיבה ישירה לטבלאות.

-- תיקון: הדרגה סג''מ (כפי שהיא כתובה ב-OFFICER_RANKS ב-lib/roles.ts) מתנרמלת
-- ל'סגמ' — עם מ' רגילה — ולא זוהתה כדרגת קצין, כי הרשימה הכילה רק 'סגם'.
create or replace function public.is_officer_rank(p_rank varchar)
returns boolean
language sql immutable
set search_path = public
as $$
  select public.normalize_rank(p_rank)
         in ('סגם', 'סגמ', 'סגן', 'סרן', 'רבסרן', 'סאל', 'אלם', 'תאל', 'אלוף');
$$;

create table if not exists public.signup_requests (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null unique references auth.users(id) on delete cascade,
  email           text not null,
  full_name       text not null,
  personal_id     text not null,
  phone           text not null,
  military_rank   text not null,
  requested_role  text not null check (requested_role in ('admin', 'instructor')),
  status          text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  handled_by      uuid references public.users(id) on delete set null,
  handled_at      timestamptz,
  note            text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table public.signup_requests is
  'בקשות הצטרפות של קצינים וחונכים שנרשמו עם Google וממתינים לאישור מפקד המגמה';

create index if not exists signup_requests_status_idx
  on public.signup_requests (status, created_at desc);

alter table public.signup_requests enable row level security;

-- המאשרים רואים הכל; המבקש רואה רק את הבקשה של עצמו (למסך "ממתין לאישור")
drop policy if exists "signup requests read" on public.signup_requests;
create policy "signup requests read" on public.signup_requests
  for select to authenticated
  using (public.is_division_admin_plus() or user_id = (select auth.uid()));

revoke all on public.signup_requests from anon, authenticated;
grant select on public.signup_requests to authenticated;

-- עדכון חי: התור אצל המאשר, והמסך של המבקש מתעדכן ברגע ההחלטה
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'signup_requests'
  ) then
    alter publication supabase_realtime add table public.signup_requests;
  end if;
end $$;

-- ───────────────────────────────────────────────────────────────
-- הרשמה של המשתמש המחובר (אחרי חזרה מ-Google)
-- ───────────────────────────────────────────────────────────────
create or replace function public.google_signup(
  p_kind        text,           -- 'soldier' | 'staff'
  p_full_name   text,
  p_personal_id text,
  p_phone       text,
  p_rank        text default null,
  p_role        text default null  -- לסגל: 'admin' | 'instructor'
) returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid    uuid := auth.uid();
  v_email  text;
  v_google boolean;
  v_name   text := btrim(coalesce(p_full_name, ''));
  v_pid    text := btrim(coalesce(p_personal_id, ''));
  v_phone  text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_rank   text := nullif(btrim(coalesce(p_rank, '')), '');
  v_req    uuid;
  v_admins uuid[];
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select u.email,
         coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google'
    into v_email, v_google
    from auth.users u
   where u.id = v_uid;

  if not coalesce(v_google, false) then
    raise exception 'not_google_account';
  end if;

  -- כבר רשום — אין מה לעשות
  if exists (select 1 from public.users where id = v_uid) then
    return jsonb_build_object('ok', true, 'status', 'active');
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'invalid_name';
  end if;
  if v_pid !~ '^[0-9]{5,9}$' then
    raise exception 'invalid_personal_id';
  end if;
  if v_phone !~ '^05[0-9]{8}$' then
    raise exception 'invalid_phone';
  end if;

  -- מספר אישי הוא המזהה של אדם במערכת — לא שני חשבונות לאותו אדם
  if exists (select 1 from public.users where personal_id = v_pid)
     or exists (select 1 from public.signup_requests
                 where personal_id = v_pid and user_id <> v_uid and status = 'pending') then
    raise exception 'personal_id_taken';
  end if;

  if p_kind = 'soldier' then
    insert into public.users (id, email, personal_id, full_name, role, phone, military_rank, must_change_password)
    values (v_uid, v_email, v_pid, v_name, 'user', v_phone, v_rank, false);
    return jsonb_build_object('ok', true, 'status', 'active');
  end if;

  if coalesce(p_kind, '') <> 'staff' then
    raise exception 'invalid_kind';
  end if;

  if coalesce(p_role, '') not in ('admin', 'instructor') then
    raise exception 'invalid_role';
  end if;
  if v_rank is null then
    raise exception 'rank_required';
  end if;
  -- אותו כלל כמו resolveRole ב-lib/roles.ts: דרגת קצין ↔ קצין
  if (p_role = 'admin') <> public.is_officer_rank(v_rank) then
    raise exception 'rank_role_mismatch';
  end if;

  insert into public.signup_requests
    (user_id, email, full_name, personal_id, phone, military_rank, requested_role)
  values (v_uid, v_email, v_name, v_pid, v_phone, v_rank, p_role)
  on conflict (user_id) do update
     set full_name      = excluded.full_name,
         personal_id    = excluded.personal_id,
         phone          = excluded.phone,
         military_rank  = excluded.military_rank,
         requested_role = excluded.requested_role,
         status         = 'pending',
         handled_by     = null,
         handled_at     = null,
         note           = null,
         created_at     = now(),
         updated_at     = now()
  returning id into v_req;

  select array_agg(id) into v_admins
    from public.users where role in ('division_admin', 'super_admin');

  perform public.notify_users(
    v_admins,
    'signup_request',
    null,  -- request_id הוא FK לאימונים; המזהה עובר ב-data
    'בקשת הצטרפות חדשה',
    v_name || ' מבקש להצטרף כ' || case p_role when 'admin' then 'קצין' else 'חונך' end,
    jsonb_build_object('signup_id', v_req, 'user_name', v_name, 'role', p_role)
  );

  return jsonb_build_object('ok', true, 'status', 'pending', 'request_id', v_req);
end;
$$;

revoke all on function public.google_signup(text, text, text, text, text, text) from public, anon;
grant execute on function public.google_signup(text, text, text, text, text, text) to authenticated;

-- ───────────────────────────────────────────────────────────────
-- החלטה על בקשה — מפקד המגמה ומגמת הרבנות בלבד
-- ───────────────────────────────────────────────────────────────
create or replace function public.decide_signup_request(
  p_request_id uuid,
  p_approve    boolean,
  p_note       text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_req       public.signup_requests%rowtype;
  v_actor     uuid := auth.uid();
  v_commander uuid;
begin
  if not public.is_division_admin_plus() then
    raise exception 'not_allowed';
  end if;

  select * into v_req from public.signup_requests where id = p_request_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'already_decided';
  end if;

  if not p_approve then
    update public.signup_requests
       set status = 'rejected', handled_by = v_actor, handled_at = now(),
           note = nullif(btrim(coalesce(p_note, '')), ''), updated_at = now()
     where id = p_request_id;
    return jsonb_build_object('ok', true, 'status', 'rejected');
  end if;

  if not public.can_assign_role(v_req.requested_role) then
    raise exception 'not_allowed_role';
  end if;
  if not exists (select 1 from auth.users where id = v_req.user_id) then
    raise exception 'account_deleted';
  end if;
  if exists (select 1 from public.users where id = v_req.user_id) then
    raise exception 'already_registered';
  end if;
  if exists (select 1 from public.users where personal_id = v_req.personal_id) then
    raise exception 'personal_id_taken';
  end if;

  insert into public.users
    (id, email, personal_id, full_name, role, phone, unit_symbol, military_rank, must_change_password)
  values
    (v_req.user_id, v_req.email, v_req.personal_id, v_req.full_name, v_req.requested_role,
     v_req.phone, 'המרכז לאימונים לוגיסטיים', v_req.military_rank, false);

  -- קצין וחונך הם חיילי המגמה. המפקד הישיר: המאשר אם הוא ברשומת החיילים,
  -- אחרת מפקד המגמה. אפשר לשנות אחר כך במסך חיילי המגמה.
  select s.id into v_commander
    from public.soldiers s
    join public.users u on u.id = s.user_id
   where u.id = v_actor and u.role in ('division_admin', 'admin');
  if v_commander is null then
    select s.id into v_commander
      from public.soldiers s
      join public.users u on u.id = s.user_id
     where u.role = 'division_admin'
     order by s.created_at
     limit 1;
  end if;

  insert into public.soldiers (user_id, rank, commander_id)
  values (v_req.user_id, v_req.military_rank, v_commander)
  on conflict (user_id) do nothing;

  update public.signup_requests
     set status = 'approved', handled_by = v_actor, handled_at = now(),
         note = nullif(btrim(coalesce(p_note, '')), ''), updated_at = now()
   where id = p_request_id;

  perform public.notify_users(
    array[v_req.user_id],
    'signup_approved',
    null,
    'ההצטרפות אושרה',
    'ברוך הבא למערכת. הגישה שלך פעילה.',
    jsonb_build_object('signup_id', p_request_id)
  );

  return jsonb_build_object('ok', true, 'status', 'approved');
end;
$$;

revoke all on function public.decide_signup_request(uuid, boolean, text) from public, anon;
grant execute on function public.decide_signup_request(uuid, boolean, text) to authenticated;

notify pgrst, 'reload schema';
