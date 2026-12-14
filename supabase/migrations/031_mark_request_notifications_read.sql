-- סימון כל ההתראות של אימון מסוים כנקראו.
--
-- כשמשתמש מתייחס לאימון (לוחץ על הכרטיס שלו), ההתראות שלו על אותו אימון
-- מפסיקות להיות רלוונטיות: הן יורדות מהפעמון ומהסימון על הכרטיס,
-- ונשארות רק בתיבת הדואר.

CREATE OR REPLACE FUNCTION public.mark_notifications_read_for_request(p_request_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF auth.uid() IS NULL OR p_request_id IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE public.notifications
     SET read_at = now()
   WHERE user_id = auth.uid()
     AND request_id = p_request_id
     AND read_at IS NULL;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END $$;

REVOKE ALL ON FUNCTION public.mark_notifications_read_for_request(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mark_notifications_read_for_request(uuid) TO authenticated;
