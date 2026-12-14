-- 050: הגנה על הדרגה והתפקיד הצבאי מפני דריסה
--
-- הבאג: עדכון משתמש מגוף כלשהו (שינוי תפקיד, טלפון, סימול יחידה) שלח
-- p_military_rank ריק, וה-RPC תרגם ריק ל-NULL וכתב אותו על הדרגה הקיימת.
-- כלומר: כל עדכון שאינו נוגע לדרגה — מחק אותה.
--
-- התיקון: טריגר שמגן על השדות ברמת המסד. עדכון שמייצר NULL בדרגה או
-- בתפקיד הצבאי, כשלפניו היה ערך — משאיר את הערך הקיים. כך זה מוגן מכל
-- נתיב, גם כזה שייכתב בעתיד ולא יכיר את הכלל.
--
-- הערה: לכן גם אין יותר "ניקוי דרגה" דרך עדכון. דרגה נמחקת רק במחיקת
-- המשתמש או בפעולה מפורשת שתסומן ככזו.

create or replace function public.guard_user_rank_fields()
returns trigger
language plpgsql
as $$
begin
  if new.military_rank is null and old.military_rank is not null then
    new.military_rank := old.military_rank;
  end if;

  if new.military_role is null and old.military_role is not null then
    new.military_role := old.military_role;
  end if;

  return new;
end;
$$;

drop trigger if exists guard_user_rank_fields_trg on public.users;
create trigger guard_user_rank_fields_trg
  before update on public.users
  for each row
  execute function public.guard_user_rank_fields();

comment on function public.guard_user_rank_fields() is
  'מונע דריסת דרגה או תפקיד צבאי ב-NULL מעדכונים שאינם נוגעים בהם';

-- שחזור הדרגה שנמחקה: הדרגה שמורה גם בטבלת החיילים, ומשם היא משוחזרת.
-- אין כאן ניחוש — אם אין דרגה בטבלת החיילים, לא נכתב דבר.
update public.users u
   set military_rank = s.rank
  from public.soldiers s
 where s.user_id = u.id
   and u.military_rank is null
   and s.rank is not null
   and btrim(s.rank) <> '';
