-- 063: משוב לאחר אימון
--
-- האימון נסגר על ידי הקצין או החונך, אבל לא נחשב גמור עד שהמשתמש ממלא
-- משוב. המשוב מדרג שלושה גורמים בנפרד — החונך, הקצין והאימון עצמו —
-- כדי שדירוג נמוך יידע להצביע על הגורם ולא על "הכל ביחד".

alter table public.training_requests
  add column if not exists completed_at timestamptz,
  add column if not exists closed_at    timestamptz;

create table if not exists public.training_feedback (
  id                uuid primary key default gen_random_uuid(),
  request_id        uuid not null references public.training_requests(id) on delete cascade,
  user_id           uuid not null references public.users(id) on delete cascade,
  clarity           integer check (clarity between 1 and 5),
  realism           integer check (realism between 1 and 5),
  tools             integer check (tools between 1 and 5),
  instructor_score  integer check (instructor_score between 1 and 5),
  readiness         integer check (readiness between 1 and 5),
  officer_score     integer check (officer_score between 1 and 5),
  envelope          integer check (envelope between 1 and 5),
  keep              text,
  improve           text,
  created_at        timestamptz not null default now(),
  unique (request_id, user_id)
);

create index if not exists training_feedback_request_idx on public.training_feedback (request_id);

alter table public.training_feedback enable row level security;

drop policy if exists "feedback read" on public.training_feedback;
create policy "feedback read" on public.training_feedback
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_division_admin_plus()
    or exists (
      select 1 from public.training_assignments a
       where a.request_id = training_feedback.request_id
         and a.user_id = auth.uid()
    )
  );

grant select, insert on public.training_feedback to authenticated;

-- סגירת אימון: הקצין או החונך המשובצים, או מפקד מגמה ומעלה
create or replace function public.complete_training(p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_role   text;
  v_allowed boolean;
  v_user   uuid;
begin
  select role into v_role from public.users where id = v_uid;

  select exists (
    select 1 from public.training_assignments
     where request_id = p_request_id and user_id = v_uid
  ) into v_allowed;

  if coalesce(v_role, '') not in ('division_admin', 'super_admin') and not v_allowed then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;

  update public.training_requests
     set completed_at = coalesce(completed_at, now())
   where id = p_request_id
   returning user_id into v_user;

  if v_user is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  perform public.notify_users(
    array[v_user], 'training_completed', p_request_id,
    'האימון הסתיים',
    'נשמח למשוב קצר על האימון',
    jsonb_build_object('request_id', p_request_id)
  );

  return jsonb_build_object('ok', true);
end;
$$;

-- מילוי משוב: המבקש בלבד. ההתראה הולכת למי שרלוונטי — לא לממלא.
create or replace function public.submit_feedback(
  p_request_id uuid,
  p_clarity integer, p_realism integer, p_tools integer,
  p_instructor integer, p_readiness integer, p_officer integer, p_envelope integer,
  p_keep text default null, p_improve text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_owner uuid;
  v_admins uuid[];
  v_staff  uuid[];
  v_name  text;
begin
  select user_id into v_owner from public.training_requests where id = p_request_id;
  if v_owner is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_owner <> v_uid then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;

  insert into public.training_feedback (
    request_id, user_id, clarity, realism, tools, instructor_score,
    readiness, officer_score, envelope, keep, improve
  ) values (
    p_request_id, v_uid, p_clarity, p_realism, p_tools, p_instructor,
    p_readiness, p_officer, p_envelope, nullif(btrim(coalesce(p_keep,'')),''), nullif(btrim(coalesce(p_improve,'')),'')
  )
  on conflict (request_id, user_id) do update set
    clarity = excluded.clarity, realism = excluded.realism, tools = excluded.tools,
    instructor_score = excluded.instructor_score, readiness = excluded.readiness,
    officer_score = excluded.officer_score, envelope = excluded.envelope,
    keep = excluded.keep, improve = excluded.improve;

  update public.training_requests
     set closed_at = coalesce(closed_at, now())
   where id = p_request_id;

  select full_name into v_name from public.users where id = v_uid;

  select array_agg(id) into v_admins from public.users where role in ('division_admin','super_admin');
  select array_agg(distinct user_id) into v_staff from public.training_assignments where request_id = p_request_id;

  if v_admins is not null then
    perform public.notify_users(
      v_admins, 'feedback_received', p_request_id,
      'התקבל משוב על אימון',
      coalesce(v_name, 'משתמש') || ' מילא משוב',
      jsonb_build_object('request_id', p_request_id)
    );
  end if;

  if v_staff is not null then
    perform public.notify_users(
      v_staff, 'feedback_received', p_request_id,
      'התקבל משוב על אימון שהעברת',
      coalesce(v_name, 'משתמש') || ' מילא משוב',
      jsonb_build_object('request_id', p_request_id)
    );
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.complete_training(uuid) to authenticated;
grant execute on function public.submit_feedback(uuid,integer,integer,integer,integer,integer,integer,integer,text,text) to authenticated;
