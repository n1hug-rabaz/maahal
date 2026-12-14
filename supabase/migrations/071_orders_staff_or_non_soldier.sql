-- 071: בקשת אימון — הכלל המדויק
--
-- 070 חסמה את ההזמנה לכל מי שאינו צוות. הכלל הנכון:
--   · משתמש שאינו חייל במגמה — מזמין כרגיל.
--   · חייל במגמה — רק קצין, מפקד מגמה ומגמת הרבנות מזמינים.
--     חונך וחייל במגמה אינם מזמינים.
--
-- האכיפה כאן ולא רק במסך: קריאה ישירה ל-API נדחית באותו כלל.

drop policy if exists "Users can insert their own requests" on public.training_requests;
drop policy if exists "Staff can insert training requests" on public.training_requests;
drop policy if exists "Orders: staff or non-soldier" on public.training_requests;

create policy "Orders: staff or non-soldier"
  on public.training_requests for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and (
      public.is_staff()
      or not exists (
        select 1 from public.soldiers s where s.user_id = auth.uid()
      )
    )
  );
