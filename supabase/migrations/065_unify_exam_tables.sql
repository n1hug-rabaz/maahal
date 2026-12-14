-- 065: איחוד טבלאות המבחן
--
-- נוצרו שתי טבלאות לאותו דבר: exam_attempts (055) ו-learning_exam_results (052).
-- הקוד קורא וכותב ל-exam_attempts בלבד, והיא גם שומרת היסטוריית ניסיונות
-- (שורה לכל ניסיון) — ולכן היא זו שנשארת.
--
-- learning_exam_results ריקה משימוש: אין לה קורא בקוד. לפני המחיקה מועתקות
-- ממנה שורות שלא קיימות ב-exam_attempts, כדי לא לאבד נתון.
--
-- להריץ רק אחרי שהקוד שנדחף (בלי learning_exam_results) כבר פרוס.

insert into public.exam_attempts (user_id, module_key, score, passed, taken_at)
select r.user_id, r.module_key, r.score, r.passed, r.taken_at
  from public.learning_exam_results r
 where not exists (
   select 1 from public.exam_attempts a
    where a.user_id = r.user_id
      and a.module_key = r.module_key
      and a.taken_at = r.taken_at
 );

drop table if exists public.learning_exam_results;
