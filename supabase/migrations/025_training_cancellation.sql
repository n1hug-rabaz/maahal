-- סטטוס ביטול נפרד מדחייה.
-- ביטול הוא אימון שאושר ואחר כך בוטל; דחייה היא בקשה שלא אושרה מלכתחילה.
-- שני מצבים שונים, ולכן גם שני סטטוסים שונים ותוויות שונות במסך.

-- 1. הרחבת רשימת הסטטוסים
DO $$
DECLARE c text;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
     WHERE conrelid = 'public.training_requests'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.training_requests DROP CONSTRAINT %I', c);
  END LOOP;
END $$;

ALTER TABLE public.training_requests
  ADD CONSTRAINT training_requests_status_check
  CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'cancelled'));

-- 2. סיבת הביטול, בנפרד מסיבת הדחייה
ALTER TABLE public.training_requests
  ADD COLUMN IF NOT EXISTS cancellation_reason text;

-- 3. ביטול אימון מאושר
CREATE OR REPLACE FUNCTION public.cancel_training(
  p_request_id uuid,
  p_reason     text
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
BEGIN
  IF NOT public.can_decide_training() THEN
    RAISE EXCEPTION 'אין הרשאה לבטל אימון';
  END IF;

  SELECT status INTO v_status FROM public.training_requests WHERE id = p_request_id;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'הבקשה לא נמצאה';
  END IF;

  IF v_status <> 'approved' THEN
    RAISE EXCEPTION 'אפשר לבטל רק אימון שאושר';
  END IF;

  IF coalesce(btrim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'חובה לציין סיבת ביטול';
  END IF;

  UPDATE public.training_requests
     SET status              = 'cancelled',
         cancellation_reason = btrim(p_reason),
         decided_at          = now(),
         decided_by          = auth.uid(),
         updated_at          = now()
   WHERE id = p_request_id;
END $$;

REVOKE ALL ON FUNCTION public.cancel_training(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.cancel_training(uuid, text) TO authenticated;
