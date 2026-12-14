-- 067: בקשת איפוס סיסמה — אחת בכל חלון, בלי הצפה
--
-- הבעיה: כל שליחה של הטופס יצרה בקשה חדשה ושתי התראות (מפקד מגמה ומגמת
-- הרבנות). משתמש שלחץ פעמיים, או דפדפן שניסה שוב, הציף את הפעמון ואת
-- הטלפון בהתראות זהות על אותה בקשה.
--
-- הכלל: אם כבר יש בקשה ממתינה לאותו משתמש שנפתחה ב-30 הדקות האחרונות,
-- מחזירים אותה — בלי ליצור בקשה נוספת ובלי לשלוח התראה נוספת.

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

  -- בקשה ממתינה שכבר נפתחה לאחרונה — מחזירים אותה כמו שהיא
  select id into v_req
    from public.password_reset_requests
   where user_id = v_user.id
     and status = 'pending'
     and created_at > now() - interval '30 minutes'
   order by created_at desc
   limit 1;

  if v_req is not null then
    return jsonb_build_object('ok', true, 'id', v_req, 'duplicate', true);
  end if;

  insert into public.password_reset_requests (user_id, phone, personal_code, note)
  values (v_user.id, btrim(p_phone), btrim(p_personal_code), nullif(btrim(coalesce(p_note, '')), ''))
  returning id into v_req;

  begin
    delete from auth.sessions where user_id = v_user.id;
  exception when others then
    null;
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

  return jsonb_build_object('ok', true, 'id', v_req, 'duplicate', false);
end;
$$;

grant execute on function public.request_password_reset(text, text, text) to anon, authenticated;
