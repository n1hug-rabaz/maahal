-- 051: קודי משתמש ייחודיים, מעבר המשתמשים הקיימים, ואיפוס סיסמאות
--
-- שלושה דברים:
--   1. ייחודיות מובטחת במסד — לא בהנחה של הקוד.
--   2. מחולל קודים בצד המסד, עם בדיקת ייחודיות בלולאה.
--   3. מעבר כל המשתמשים הקיימים למערכת החדשה, ואיפוס סיסמה.
--
-- הערה על הזהות: הכניסה למערכת היא <קוד>@maal.com. לכן שינוי הקוד
-- מחייב עדכון גם של כתובת הכניסה ב-auth — אחרת המשתמש לא יוכל להיכנס.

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

-- מחזיר את המיפוי הישן→חדש, כדי שאפשר יהיה לדווח מה הקוד של כל משתמש.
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

    update public.users set personal_id = fresh where id = u.id;

    -- כתובת הכניסה נגזרת מהקוד — חייבת להתעדכן יחד איתו
    update auth.users
       set email = fresh || '@maal.com'
     where id = u.id;

    return query select u.personal_id, fresh, u.full_name;
  end loop;
end;
$$;

-- ---------- 4. איפוס סיסמאות ----------

create or replace function public.reset_all_logins(p_new text)
returns int
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  affected int;
begin
  if p_new is null or length(p_new) < 8 then
    raise exception 'סיסמה קצרה מדי';
  end if;

  -- שימוש ב-set (עמודה) = row(...) — שקול ל-set עמודה = ערך
  update auth.users
     set (encrypted_password) = row(crypt(p_new, gen_salt('bf'))),
         email_confirmed_at = coalesce(email_confirmed_at, now())
   where id in (select id from public.users);

  get diagnostics affected = row_count;
  return affected;
end;
$$;

-- רק מנהל-על יכול להריץ את שתי הפעולות האלה מהאפליקציה
revoke all on function public.rotate_user_codes() from public, anon, authenticated;
revoke all on function public.reset_all_logins(text) from public, anon, authenticated;

comment on function public.next_user_code() is 'קוד משתמש ייחודי: 6 ספרות + ספרת ביקורת';
comment on function public.rotate_user_codes() is 'החלפת קודי כל המשתמשים לקודים החדשים, כולל כתובת הכניסה';
comment on function public.reset_all_logins(text) is 'איפוס סיסמת כל המשתמשים';
