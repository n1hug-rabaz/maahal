-- 004_add_user_fields.sql

-- עמודות נוספות לפרופיל המשתמש
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS personal_id text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS military_rank text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS military_role text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS base_name text;

-- ערכי ברירת מחדל למשתמש הקיים
UPDATE public.users SET
  personal_id = '—',
  phone = '—',
  military_rank = '—',
  military_role = '—',
  base_name = '—'
WHERE personal_id IS NULL;
