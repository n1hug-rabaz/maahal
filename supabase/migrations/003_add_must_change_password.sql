
-- Add must_change_password column to users table
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN DEFAULT true;

-- Update existing users (like the one we already created)
UPDATE public.users SET must_change_password = true WHERE email = 'admin@maal.co.il';
