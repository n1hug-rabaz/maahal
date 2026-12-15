-- 086: אישור בקשת סגל גם כשיש כבר פרופיל user (שדרוג תפקיד)
--
-- אחרי הרשמת חייל ואז בקשת קצין/חונך, decide_signup_request נכשל ב-
-- already_registered כי השורה ב-public.users כבר קיימת. במקרה הזה מעדכנים
-- את התפקיד במקום להכניס שורה חדשה.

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
  v_existing  public.users%rowtype;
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

  select * into v_existing from public.users where id = v_req.user_id;

  if found then
    -- כבר יש פרופיל: מותר לשדרג מ-user (או מאותו תפקיד מבוקש שטרם אושר בבקשה)
    if v_existing.role not in ('user', v_req.requested_role) then
      raise exception 'already_registered';
    end if;
    if exists (
         select 1 from public.users
          where personal_id = v_req.personal_id and id <> v_req.user_id
       ) then
      raise exception 'personal_id_taken';
    end if;

    update public.users
       set email = v_req.email,
           personal_id = v_req.personal_id,
           full_name = v_req.full_name,
           role = v_req.requested_role,
           phone = v_req.phone,
           unit_symbol = coalesce(nullif(unit_symbol, ''), 'המרכז לאימונים לוגיסטיים'),
           military_rank = v_req.military_rank,
           must_change_password = false,
           updated_at = now()
     where id = v_req.user_id;
  else
    if exists (select 1 from public.users where personal_id = v_req.personal_id) then
      raise exception 'personal_id_taken';
    end if;

    insert into public.users
      (id, email, personal_id, full_name, role, phone, unit_symbol, military_rank, must_change_password)
    values
      (v_req.user_id, v_req.email, v_req.personal_id, v_req.full_name, v_req.requested_role,
       v_req.phone, 'המרכז לאימונים לוגיסטיים', v_req.military_rank, false);
  end if;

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
  on conflict (user_id) do update
     set rank = excluded.rank,
         commander_id = coalesce(public.soldiers.commander_id, excluded.commander_id);

  update public.signup_requests
     set status = 'approved', handled_by = v_actor, handled_at = now(),
         note = nullif(btrim(coalesce(p_note, '')), ''), updated_at = now()
   where id = p_request_id;

  begin
    perform public.notify_users(
      array[v_req.user_id],
      'signup_approved',
      null,
      'ההצטרפות אושרה',
      'ברוך הבא למערכת. הגישה שלך פעילה.',
      jsonb_build_object('signup_id', p_request_id)
    );
  exception when others then
    null;
  end;

  return jsonb_build_object('ok', true, 'status', 'approved');
end;
$$;

notify pgrst, 'reload schema';
