-- 066: שמירת ציון מבחן דרך השרת
--
-- הקוד שמר את הציון מהדפדפן: getUser() ואז insert. אם getUser לא החזיר משתמש
-- (סשן שעדיין נטען, מטמון, כשל רשת) הציון אבד בשקט — בלי שגיאה ובלי סימן.
--
-- הפונקציה הזו מקבלת רק את המודול והציון. את מי שמילא היא לוקחת מ-auth.uid()
-- בשרת, ולכן אין לדפדפן דרך לזייף משתמש או לכתוב בשם אחר.

create or replace function public.submit_exam_attempt(
  p_module_key text,
  p_score      integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sc  integer := greatest(0, least(100, coalesce(p_score, 0)));
begin
  if v_uid is null then
    raise exception 'אין משתמש מחובר';
  end if;

  insert into public.exam_attempts (user_id, module_key, score, passed)
  values (v_uid, p_module_key, v_sc, v_sc >= 80);
end;
$$;

revoke all on function public.submit_exam_attempt(text, integer) from public, anon;
grant execute on function public.submit_exam_attempt(text, integer) to authenticated;
