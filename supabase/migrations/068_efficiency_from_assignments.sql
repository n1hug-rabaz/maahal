-- 068: מד היעילות נמדד מהשיבוצים בפועל
--
-- admin_soldier_training_counts ספרה אימונים לפי request_data->trainee->personalId
-- — כלומר "כמה פעמים האדם הזה היה החניך". אבל מד היעילות מוצג לחונכים
-- ולקצינים, ומודד כמה אימונים הם העבירו. המפתח שחיפש לא קיים בבקשות
-- שנפתחו דרך האפליקציה (שם נשמרים requesterName/contactPhone), ולכן כולם
-- קיבלו 0 — גם כשיש מאות שיבוצים.
--
-- עכשיו: ספירת אימונים מאושרים שבהם המשתמש משובץ, כחונך או כקצין.

create or replace function public.admin_soldier_training_counts()
returns table (personal_id text, training_count bigint)
language sql
security definer
stable
set search_path = public
as $$
  select
    u.personal_id,
    count(tr.id) as training_count
  from public.users u
  left join public.training_assignments a on a.user_id = u.id
  left join public.training_requests tr
         on tr.id = a.request_id and tr.status = 'approved'
  where public.is_staff()
    and u.personal_id is not null
  group by u.personal_id;
$$;
