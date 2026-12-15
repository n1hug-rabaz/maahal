-- 085: הרשמת סגל ב-Neon לא נכשלת בגלל pg_net חסר + שדרוג מ-user לבקשת סגל
--
-- 1) הטריגר dispatch_push_notification הוגדר עם search_path שכולל schema net.
--    ב-Neon אין pg_net → כל INSERT ל-notifications (כולל notify_users בהרשמת סגל)
--    נכשל ב-"schema net does not exist", והטרנזקציה של google_signup מתגלגלת.
--    חיילים לא נפגעו כי מסלול soldier לא קורא ל-notify_users.
--
-- 2) אם כבר נוצר פרופיל user (הרשמת חייל) ואז מנסים סגל — הפונקציה החזירה
--    status=active בלי ליצור signup_request. עכשיו במסלול staff עם role=user
--    נוצרת/מתעדכנת בקשת הצטרפות (upsert).

create or replace function public.dispatch_push_notification()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_secret text;
  v_url    text;
  v_on     boolean;
begin
  select coalesce(notifications_enabled, true) into v_on
    from public.users where id = new.user_id;
  if v_on is not true then
    return null;
  end if;

  select value into v_secret from public.app_config where key = 'push_secret';
  select value into v_url    from public.app_config where key = 'push_url';

  if coalesce(v_secret, '') = '' or coalesce(v_url, '') = '' then
    return null;
  end if;

  -- pg_net לא קיים בכל סביבה (Neon מקומי). כישלון דחיפה לא יבטל את ההתראה.
  begin
    perform net.http_post(
      url     := v_url,
      body    := jsonb_build_object(
                   'id', new.id, 'user_id', new.user_id,
                   'title', new.title, 'body', new.body),
      headers := jsonb_build_object(
                   'Content-Type', 'application/json',
                   'x-push-secret', v_secret),
      timeout_milliseconds := 8000
    );
    update public.notifications set pushed_at = now() where id = new.id;
  exception when others then
    null;
  end;

  return null;
end;
$$;

create or replace function public.google_signup(
  p_kind        text,
  p_full_name   text,
  p_personal_id text,
  p_phone       text,
  p_rank        text default null,
  p_role        text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid      uuid := auth.uid();
  v_email    text;
  v_google   boolean;
  v_name     text := btrim(coalesce(p_full_name, ''));
  v_pid      text := btrim(coalesce(p_personal_id, ''));
  v_phone    text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_rank     text := nullif(btrim(coalesce(p_rank, '')), '');
  v_req      uuid;
  v_admins   uuid[];
  v_existing public.users%rowtype;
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

  select * into v_existing from public.users where id = v_uid;

  -- כבר רשום בתפקיד שאינו user רגיל — אין מה לעשות
  if found and v_existing.role is distinct from 'user' then
    return jsonb_build_object('ok', true, 'status', 'active');
  end if;

  -- כבר רשום כחייל/משתמש ומבקש שוב חייל — פעיל
  if found and coalesce(p_kind, '') = 'soldier' then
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

  -- מספר אישי תפוס אצל משתמש אחר
  if exists (
       select 1 from public.users
        where personal_id = v_pid and id <> v_uid
     )
     or exists (
       select 1 from public.signup_requests
        where personal_id = v_pid and user_id <> v_uid and status = 'pending'
     ) then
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

  begin
    perform public.notify_users(
      v_admins,
      'signup_request',
      null,
      'בקשת הצטרפות חדשה',
      v_name || ' מבקש להצטרף כ' || case p_role when 'admin' then 'קצין' else 'חונך' end,
      jsonb_build_object('signup_id', v_req, 'user_name', v_name, 'role', p_role)
    );
  exception when others then
    null;
  end;

  return jsonb_build_object('ok', true, 'status', 'pending', 'request_id', v_req);
end;
$$;

notify pgrst, 'reload schema';
