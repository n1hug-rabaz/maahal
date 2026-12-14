-- 060: בקשות איפוס סיסמה
--
-- אין מייל במערכת, ולכן "שכחתי סיסמה" אינו קישור איפוס אוטומטי אלא בקשה
-- אנושית: המשתמש מוסר טלפון וקוד מזהה, מפקד המגמה או מגמת הרבנות מטפלים,
-- והבקשה מגיעה גם למערך ההתראות.

create table if not exists public.password_reset_requests (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references public.users(id) on delete cascade,
  phone         text not null,
  personal_code text not null,
  status        text not null default 'pending' check (status in ('pending', 'done', 'rejected')),
  handled_by    uuid references public.users(id),
  handled_at    timestamptz,
  note          text,
  created_at    timestamptz not null default now()
);

create index if not exists password_reset_pending_idx
  on public.password_reset_requests (status, created_at desc);

alter table public.password_reset_requests enable row level security;

-- רק מפקד מגמה ומגמת הרבנות רואים ומטפלים
drop policy if exists "reset requests read admin" on public.password_reset_requests;
create policy "reset requests read admin" on public.password_reset_requests
  for select to authenticated using (public.is_division_admin_plus());

drop policy if exists "reset requests update admin" on public.password_reset_requests;
create policy "reset requests update admin" on public.password_reset_requests
  for update to authenticated
  using (public.is_division_admin_plus())
  with check (public.is_division_admin_plus());

grant select, update on public.password_reset_requests to authenticated;

-- פתיחת בקשה מהמסך הציבורי: המשתמש אינו מחובר, ולכן SECURITY DEFINER.
-- מזהה את המשתמש לפי הקוד האישי, ורק אם הטלפון תואם למה שבמסד.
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

  -- התראה למפקד המגמה ולמגמת הרבנות
  for v_admin in
    select id from public.users where role in ('division_admin', 'super_admin')
  loop
    perform public.notify_users(
      array[v_admin.id],
      'password_reset',
      null,  -- request_id הוא FK לאימונים; המזהה עובר ב-data
      'בקשת איפוס סיסמה',
      v_user.full_name || ' ביקש איפוס סיסמה',
      jsonb_build_object('request_id', v_req, 'user_name', v_user.full_name)
    );
  end loop;

  return jsonb_build_object('ok', true, 'request_id', v_req);
end;
$$;

grant execute on function public.request_password_reset(text, text, text) to anon, authenticated;
