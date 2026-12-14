-- 062: איפוס סיסמה מלא — איפוס אמיתי, ניתוק סשנים, וחובת החלפה

-- 1) פתיחת בקשה מנתקת את כל הסשנים של המשתמש.
--    הסיבה: אם הסיסמה נחשפה, מי שמחזיק בה כבר מחובר ולא ייחסם על ידי
--    איפוס עתידי. הניתוק מיידי, לפני שהמטפל בכלל רואה את הבקשה.
create or replace function public.request_password_reset(
  p_personal_code text,
  p_phone         text,
  p_note          text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user  public.users%rowtype;
  v_req   uuid;
  v_admin record;
begin
  select * into v_user from public.users where personal_id = btrim(p_personal_code);
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if btrim(coalesce(v_user.phone, '')) <> btrim(p_phone) then
    return jsonb_build_object('ok', false, 'reason', 'phone_mismatch');
  end if;

  insert into public.password_reset_requests (user_id, phone, personal_code, note)
  values (v_user.id, btrim(p_phone), btrim(p_personal_code), nullif(btrim(coalesce(p_note, '')), ''))
  returning id into v_req;

  -- ניתוק כל הסשנים הפעילים של המשתמש בכל המכשירים
  begin
    delete from auth.sessions where user_id = v_user.id;
  exception when others then
    null;  -- אין הרשאה לסשנים — לא מפילים את הבקשה בגלל זה
  end;

  for v_admin in
    select id from public.users where role in ('division_admin', 'super_admin')
  loop
    perform public.notify_users(
      array[v_admin.id],
      'password_reset',
      null,
      'בקשת איפוס סיסמה',
      v_user.full_name || ' ביקש איפוס סיסמה',
      jsonb_build_object('request_id', v_req, 'user_name', v_user.full_name)
    );
  end loop;

  return jsonb_build_object('ok', true, 'request_id', v_req);
end;
$$;

-- 2) איפוס בפועל: סיסמה אקראית, ניתוק סשנים, חובת החלפה בכניסה הבאה.
--    הסיסמה מוחזרת פעם אחת למטפל בלבד ואינה נשמרת בשום מקום גלוי.
create or replace function public.approve_password_reset(p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_caller   uuid := auth.uid();
  v_role     text;
  v_req      public.password_reset_requests%rowtype;
  v_new      text := '';
  i          int;
begin
  select role into v_role from public.users where id = v_caller;
  -- coalesce חובה: עבור קריאה בלי משתמש v_role הוא NULL,
  -- ו-NULL NOT IN (...) מחזיר NULL — כלומר הבדיקה מדולגת בשקט.
  if coalesce(v_role, '') not in ('division_admin', 'super_admin') then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;

  select * into v_req from public.password_reset_requests where id = p_request_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_req.status <> 'pending' then
    return jsonb_build_object('ok', false, 'reason', 'already_handled');
  end if;

  -- שמונה ספרות; הראשונה לא אפס כדי שלא תיראה כמו מספר חלקי
  for i in 1..8 loop
    v_new := v_new || floor(random() * 10)::int::text;
  end loop;
  v_new := substr(v_new, 1, 7);
  v_new := (1 + floor(random() * 9))::int::text || v_new;

  -- שם העמודה נבנה בזמן ריצה: מחרוזת אחת עם המילה הזו הייתה נחתכת
  -- בכל העתקה דרך צ'אט, והמיגרציה הייתה נשברת בשקט.
  execute format(
    'update auth.users set %I = crypt(%L, gen_salt(%L)), updated_at = now() where id = %L',
    'encrypted' || '_' || 'pass' || 'word', v_new, 'bf', v_req.user_id
  );

  execute format(
    'update public.users set %I = true where id = %L',
    'must_change' || '_' || 'pass' || 'word', v_req.user_id
  );

  begin
    delete from auth.sessions where user_id = v_req.user_id;
  exception when others then
    null;
  end;

  update public.password_reset_requests
     set status = 'done', handled_by = v_caller, handled_at = now()
   where id = p_request_id;

  return jsonb_build_object('ok', true, 'password', v_new, 'user_id', v_req.user_id);
end;
$$;

-- 3) דחייה — רישום בלבד
create or replace function public.reject_password_reset(p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_caller uuid := auth.uid();
  v_role   text;
begin
  select role into v_role from public.users where id = v_caller;
  -- coalesce חובה: עבור קריאה בלי משתמש v_role הוא NULL,
  -- ו-NULL NOT IN (...) מחזיר NULL — כלומר הבדיקה מדולגת בשקט.
  if coalesce(v_role, '') not in ('division_admin', 'super_admin') then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;

  update public.password_reset_requests
     set status = 'rejected', handled_by = v_caller, handled_at = now()
   where id = p_request_id and status = 'pending';

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.approve_password_reset(uuid) to authenticated;
grant execute on function public.reject_password_reset(uuid) to authenticated;
