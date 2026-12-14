-- 073: הסרת רב הפקודות (מודה) מהמערכת
--
-- רב הפקודות אינו רלוונטי כרגע. ההסרה כוללת את פונקציית החיפוש,
-- שתי הטבלאות שלה וכל התלות בהן. אין מחיקה של נתוני אימונים או לומדות.

drop function if exists public.search_orders(text, int);
drop table if exists public.order_sections cascade;
drop table if exists public.order_documents cascade;
