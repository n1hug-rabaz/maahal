
-- Migration: Drop profiles table (redundant with users)
DROP TABLE IF EXISTS public.profiles CASCADE;
