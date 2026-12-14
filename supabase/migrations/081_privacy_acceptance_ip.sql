-- 081: תיעוד אישור המסמכים כולל כתובת IP
--
-- תקנה 12 לצ'קליסט: טופס הסכמה חייב לשמור זהות, זמן, גרסת נוסח — ובלי
-- כתובת IP אין הוכחה מי אישר ומאיפה. הכתובת נקראת בשרת (headers) ומועברת
-- לכאן כפרמטר, משום שפונקציית מסד אינה רואה את בקשת הדפדפן.
--
-- הפונקציה מעדכנת אך ורק את השורה של המשתמש המחובר.

alter table public.users
  add column if not exists privacy_accepted_ip text;

drop function if exists public.accept_privacy(text);

create or replace function public.accept_privacy(p_version text, p_ip text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  update public.users
     set privacy_accepted_version = p_version,
         privacy_accepted_at = now(),
         privacy_accepted_ip = nullif(left(coalesce(p_ip, ''), 64), '')
   where id = auth.uid();
end;
$$;

revoke all on function public.accept_privacy(text, text) from public, anon;
grant execute on function public.accept_privacy(text, text) to authenticated;
