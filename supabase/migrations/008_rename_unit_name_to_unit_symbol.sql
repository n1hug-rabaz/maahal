-- 008_rename_unit_name_to_unit_symbol.sql
-- שינוי שם עמודה: unit_name -> unit_symbol ("סימול יחידה")
-- ההעברה בטוחה: הקוד קורא unit_symbol || unit_name, ולכן עובד לפני ואחרי.

ALTER TABLE public.users RENAME COLUMN unit_name TO unit_symbol;
