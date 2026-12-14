-- 009_admin_permissions.sql
-- הרשאות למנהל המערכת: קריאה של כל המשתמשים וכל הבקשות,
-- ושתי פונקציות מאובטחות (SECURITY DEFINER) לעריכה ולמחיקה.
--
-- למה פונקציות ולא policy של UPDATE:
-- policy כללית של UPDATE על public.users הייתה מאפשרת למנהל לשנות
-- לעצמו את ה-role (הסלמת הרשאות). הפונקציה בודקת מי הקורא, אוסרת
-- עריכה עצמית, ומאפשרת רק את השדות המפורשים.

-- האם המשתמש המחובר הוא מנהל מערכת?
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- מנהל קורא את כל המשתמשים
DROP POLICY IF EXISTS "Admins can view all users" ON public.users;
CREATE POLICY "Admins can view all users"
  ON public.users FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- מנהל קורא את כל בקשות האימון
DROP POLICY IF EXISTS "Admins can view all requests" ON public.training_requests;
CREATE POLICY "Admins can view all requests"
  ON public.training_requests FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- עריכת משתמש (סימול יחידה חובה)
CREATE OR REPLACE FUNCTION public.admin_update_user(
  p_user_id uuid,
  p_full_name text,
  p_personal_id text,
  p_unit_symbol text,
  p_military_rank text,
  p_military_role text,
  p_phone text,
  p_role text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'אין הרשאה לבצע פעולה זו';
  END IF;

  -- מנהל לא עורך את החשבון של עצמו דרך המסך הזה
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'לא ניתן לערוך את חשבון המנהל מכאן';
  END IF;

  IF p_unit_symbol IS NULL OR btrim(p_unit_symbol) = '' THEN
    RAISE EXCEPTION 'סימול יחידה הוא שדה חובה';
  END IF;

  IF p_full_name IS NULL OR btrim(p_full_name) = '' THEN
    RAISE EXCEPTION 'שם מלא הוא שדה חובה';
  END IF;

  IF p_role NOT IN ('user', 'admin') THEN
    RAISE EXCEPTION 'תפקיד במערכת לא תקין';
  END IF;

  UPDATE public.users
     SET full_name     = btrim(p_full_name),
         personal_id   = NULLIF(btrim(coalesce(p_personal_id, '')), ''),
         unit_symbol   = btrim(p_unit_symbol),
         military_rank = NULLIF(btrim(coalesce(p_military_rank, '')), ''),
         military_role = NULLIF(btrim(coalesce(p_military_role, '')), ''),
         phone         = NULLIF(btrim(coalesce(p_phone, '')), ''),
         role          = p_role,
         updated_at    = now()
   WHERE id = p_user_id;
END;
$$;

-- מחיקת משתמש (כולל הבקשות שלו וחשבון האימות)
CREATE OR REPLACE FUNCTION public.admin_delete_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'אין הרשאה לבצע פעולה זו';
  END IF;

  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'לא ניתן למחוק את חשבון המנהל';
  END IF;

  -- public.users מפנה ל-auth.users בלי ON DELETE CASCADE, ולכן מוחקים בסדר הזה
  DELETE FROM public.training_requests WHERE user_id = p_user_id;
  DELETE FROM public.users WHERE id = p_user_id;
  DELETE FROM auth.users WHERE id = p_user_id;
END;
$$;
