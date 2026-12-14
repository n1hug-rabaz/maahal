-- 076: איחוד פרק "דוגמאות שרטוט" בתוך פרק "שיטות הסריקה" (לומדת סריקה)
--
-- הפרק השביעי בוטל: שני השרטוטים מוצגים עכשיו בתוך פרק 4, אחרי כרטיסי הבנייה.
-- לכן מספר הפרקים יורד מ-10 ל-9, והיחידות שאחרי 7 זזות מקום אחד אחורה.
--
-- סדר הפעולות חשוב: קודם מוחקים את ההתקדמות של הפרק שבוטל (אחרת ההזזה תיצור
-- התנגשות בייחוד (user_id, module_key, unit_id)), ורק אחר כך מזיזים.

UPDATE public.courses SET chapters = 9 WHERE key = 'srika';

DELETE FROM public.learning_progress
 WHERE module_key = 'srika' AND unit_id = 7;

UPDATE public.learning_progress
   SET unit_id = unit_id - 1
 WHERE module_key = 'srika' AND unit_id IN (8, 9, 10);

UPDATE public.learning_enrollments
   SET last_unit_id = CASE
         WHEN last_unit_id = 7 THEN 4      -- הפרק שבוטל: מחזירים לפרק השיטות
         WHEN last_unit_id IN (8, 9, 10) THEN last_unit_id - 1
         ELSE last_unit_id
       END
 WHERE module_key = 'srika';
