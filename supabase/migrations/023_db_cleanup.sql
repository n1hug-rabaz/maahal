-- 023_db_cleanup.sql
-- ניקוי מסד הנתונים: הסרת כפילות, ואימות ייחודיות הטיוטה.

-- ============================================================
-- 1) שתי פונקציות שעשו בדיוק אותו דבר
--    touch_updated_at (010, לחיילים) ו-update_updated_at_column
--    (007, לבקשות אימון) הן אותו קוד בדיוק. נשארת אחת, והטריגר
--    של החיילים מצביע עליה. כך יש מקום אחד שמזיז updated_at.
-- ============================================================
DROP TRIGGER IF EXISTS soldiers_touch_updated_at ON public.soldiers;

CREATE TRIGGER soldiers_touch_updated_at
  BEFORE UPDATE ON public.soldiers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP FUNCTION IF EXISTS public.touch_updated_at();

-- ============================================================
-- 2) טיוטה אחת לכל משתמש
--    מסך הזמנת האימון שומר טיוטה ב-upsert עם מודל "התנגשות על
--    user_id". בלי אילוץ ייחודיות מתאים, שמירת הטיוטה נכשלת בשקט
--    ולא נשמרת כלל. האינדקס הזה הופך את הפעולה לחוקית,
--    ואוכף את הכלל גם ברמת המסד: טיוטה פעילה אחת לכל משתמש.
-- ============================================================
CREATE UNIQUE INDEX IF NOT EXISTS training_requests_one_draft_per_user
  ON public.training_requests (user_id)
  WHERE status = 'draft';
