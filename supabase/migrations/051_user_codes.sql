-- 051: קודי משתמש ייחודיים ומעבר המשתמשים הקיימים לקודים החדשים
--
-- הכניסה למערכת היא <קוד>@maal.com, ולכן שינוי הקוד מחייב עדכון של
-- כתובת הכניסה ב-auth. בלעדיו המשתמש לא יוכל להיכנס.
--
-- איפוס הסיסמאות אינו כאן: הוא מבוצע מול Supabase מנהלתית, כדי שלא
-- לערבב שני סוגי שינויים בסקריפט אחד.

-- ---------- 1. ייחודיות ----------

create unique index if not exists users_personal_id_unique
  on public.users (personal_id)
  where personal_id is not null;

-- ---------- 2. מחולל קודים ----------

create or replace function public.luhn_digit(p_body text)
returns text
language plpgsql
immutable
as $$
declare
  i int;
  n int;
  sum int := 0;
  dbl boolean := true;
begin
  for i in reverse length(p_body)..1 loop
    n := substr(p_body, i, 1)::int;
    if dbl then
      n := n * 2;
      if n > 9 then n := n - 9; end if;
    end if;
    sum := sum + n;
    dbl := not dbl;
  end loop;
  return ((10 - (sum % 10)) % 10)::text;
end;
$$;

-- קוד חדש: 6 ספרות אקראיות + ספרת ביקורת, בלולאה עד שנמצא פנוי.
create or replace function public.next_user_code()
returns text
language plpgsql
as $$
declare
  body text;
  code text;
  tries int := 0;
begin
  loop
    tries := tries + 1;
    body := (1 + floor(random() * 9)::int)::text
         || lpad(floor(random() * 100000)::int::text, 5, '0');
    code := body || luhn_digit(body);

    exit when not exists (select 1 from public.users where personal_id = code);
    if tries >= 100 then
      raise exception 'לא נמצא קוד פנוי אחרי 100 ניסיונות';
    end if;
  end loop;
  return code;
end;
$$;

-- ---------- 3. מעבר המשתמשים הקיימים ----------

create or replace function public.rotate_user_codes()
returns table (old_code text, new_code text, full_name text)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  u record;
  fresh text;
begin
  for u in select id, personal_id, full_name from public.users order by created_at loop
    fresh := public.next_user_code();

    update public.users
       set personal_id = fresh,
           email = fresh || '@maal.com'
     where id = u.id;

    update auth.users
       set email = fresh || '@maal.com'
     where id = u.id;

    return query select u.personal_id, fresh, u.full_name;
  end loop;
end;
$$;

revoke all on function public.rotate_user_codes() from public, anon, authenticated;
revoke all on function public.next_user_code() from public, anon, authenticated;
