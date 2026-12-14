-- רענון מטמון הסכימה של PostgREST אחרי הוספת פונקציה חדשה
NOTIFY pgrst, 'reload schema';
