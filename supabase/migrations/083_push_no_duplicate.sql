-- 083: מניעת התראת דחיפה כפולה
--
-- הבעיה: טריגר על הטבלה שולח דחיפה מיד עם יצירת ההתראה, אבל לא סימן
-- pushed_at. כעבור דקה הקרון (dispatch_pending_pushes) מצא את אותה שורה
-- עם pushed_at = NULL ושלח אותה שוב — ולכן המשתמש קיבל שני פושים על אירוע אחד.
--
-- התיקון: הטריגר מסמן pushed_at לאחר השליחה, והקרון מדלג על מה שכבר נשלח.

create or replace function public.dispatch_push_notification()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'net', 'extensions'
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

  -- סימון שנשלח: בלעדיו הקרון ישלח את אותה התראה שוב כעבור דקה
  update public.notifications set pushed_at = now() where id = new.id;

  return null;
end;
$$;
