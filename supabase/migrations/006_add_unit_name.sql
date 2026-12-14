-- 006_add_unit_name.sql
-- Add unit_name column for brigade/unit assignment (e.g. גדוד 77, חטיבה 500)
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS unit_name text;
