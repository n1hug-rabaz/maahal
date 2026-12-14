-- 082: קוד הכניסה והטלפון של חיילים — רק למי שמנהל חיילים
--
-- soldiers_roster מחזירה את הרשימה למי שרשאי לראות רשומות (צוות וחונכים).
-- חונך צריך שם, דרגה ותפקיד כדי לשבץ אימונים — אבל אין לו שימוש בקוד
-- הכניסה או בטלפון של אחרים, וזו חשיפה מיותרת של פרטי זיהוי וקשר.
--
-- לכן: קוד וטלפון מוחזרים רק ל-super_admin, division_admin ו-admin
-- (שלושתם עורכים חיילים במסך), ולשאר חוזרים ריקים. שאר השדות ללא שינוי.

create or replace function public.soldiers_roster()
returns table(soldier_id uuid, user_id uuid, rank text, commander_id uuid, photo_url text,
              full_name text, personal_id text, phone text, role text, military_role text)
language sql
stable security definer
set search_path to 'public'
as $$
  select
    s.id,
    s.user_id,
    s.rank,
    s.commander_id,
    s.photo_url,
    u.full_name,
    case when public.current_role() in ('super_admin','division_admin','admin')
         then u.personal_id end,
    case when public.current_role() in ('super_admin','division_admin','admin')
         then u.phone end,
    u.role,
    u.military_role
  from public.soldiers s
  join public.users u on u.id = s.user_id
  where public.is_roster_viewer()
  order by s.created_at asc;
$$;
