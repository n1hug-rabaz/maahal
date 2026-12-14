-- 007_create_training_requests.sql
-- Create training requests table for booking system

CREATE TABLE IF NOT EXISTS public.training_requests (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'approved', 'rejected')),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  admin_notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- JSONB field for storing all request data efficiently
ALTER TABLE public.training_requests ADD COLUMN IF NOT EXISTS request_data jsonb NOT NULL DEFAULT '{}';

-- RLS Policies
ALTER TABLE public.training_requests ENABLE ROW LEVEL SECURITY;

-- Users can view only their own requests
CREATE POLICY "Users can view their own requests"
  ON public.training_requests FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Users can insert their own requests
CREATE POLICY "Users can insert their own requests"
  ON public.training_requests FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own draft requests
CREATE POLICY "Users can update their own draft requests"
  ON public.training_requests FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id AND status = 'draft')
  WITH CHECK (auth.uid() = user_id);

-- Admins can view all requests (we'll handle this via role in app layer)
-- For now, let admins have the same permissions as users plus more via middleware

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Create trigger for updated_at
CREATE TRIGGER update_training_requests_updated_at
  BEFORE UPDATE ON public.training_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
