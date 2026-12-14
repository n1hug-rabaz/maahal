-- 069: תיעוד הסכמה בתוך המסד
--
-- כל טבלה וכל עמודה מקבלות COMMENT, כך שהמשמעות נמצאת במקום שבו
-- קוראים את הסכמה — ולא רק בקוד או במסמך חיצוני.

comment on table public.app_config is 'הגדרות מערכת — מפתח וערך.';
comment on column public.app_config.value is 'ערך ההגדרה';

comment on table public.courses is 'קטלוג הלומדות והיקפן.';
comment on column public.courses.title is 'שם הלומדה';
comment on column public.courses.chapters is 'מספר פרקים';
comment on column public.courses.pass_score is 'ציון עובר';
comment on column public.courses.is_published is 'האם פתוחה ללומדים';
comment on column public.courses.created_at is 'מתי נוצרה השורה';

comment on table public.exam_attempts is 'היסטוריית ניסיונות מבחן — שורה לכל ניסיון, לא רק האחרון.';
comment on column public.exam_attempts.id is 'מזהה ייחודי';
comment on column public.exam_attempts.user_id is 'המשתמש שאליו השורה שייכת';
comment on column public.exam_attempts.module_key is 'מזהה הלומדה';
comment on column public.exam_attempts.score is 'ציון המבחן (0–100)';
comment on column public.exam_attempts.passed is 'האם עבר את הרף';
comment on column public.exam_attempts.taken_at is 'מתי הוגש המבחן';

comment on table public.learning_enrollments is 'רישום לומד ללומדה: מתי התחיל, איפה עצר, ומתי סיים.';
comment on column public.learning_enrollments.user_id is 'המשתמש שאליו השורה שייכת';
comment on column public.learning_enrollments.module_key is 'מזהה הלומדה';
comment on column public.learning_enrollments.started_at is 'מתי התחיל';
comment on column public.learning_enrollments.last_seen_at is 'מתי נראה לאחרונה';
comment on column public.learning_enrollments.completed_at is 'מתי הושלם';
comment on column public.learning_enrollments.status is 'מצב הבקשה במחזור החיים';

comment on table public.learning_feedback is 'דירוג הלומדה בכוכבים בסיום.';
comment on column public.learning_feedback.user_id is 'המשתמש שאליו השורה שייכת';
comment on column public.learning_feedback.module_key is 'מזהה הלומדה';
comment on column public.learning_feedback.rating is 'דירוג בכוכבים (1–5)';
comment on column public.learning_feedback.created_at is 'מתי נוצרה השורה';
comment on column public.learning_feedback.updated_at is 'מתי עודכנה לאחרונה';

comment on table public.learning_progress is 'התקדמות בלומדה — שורה לכל יחידה שהושלמה.';
comment on column public.learning_progress.id is 'מזהה ייחודי';
comment on column public.learning_progress.user_id is 'המשתמש שאליו השורה שייכת';
comment on column public.learning_progress.module_key is 'מזהה הלומדה';
comment on column public.learning_progress.unit_id is 'מספר היחידה בלומדה';
comment on column public.learning_progress.completed_at is 'מתי הושלם';
comment on column public.learning_progress.started_at is 'מתי התחיל';

comment on table public.notifications is 'התראות משתמש — נוצרות בטריגרים במסד, נשלחות לדחיפה ומסומנות כנקראו.';
comment on column public.notifications.id is 'מזהה ייחודי';
comment on column public.notifications.user_id is 'המשתמש שאליו השורה שייכת';
comment on column public.notifications.type is 'סוג ההתראה';
comment on column public.notifications.request_id is 'בקשת האימון שאליה השורה קשורה';
comment on column public.notifications.title is 'כותרת ההתראה';
comment on column public.notifications.body is 'גוף ההתראה';
comment on column public.notifications.data is 'נתונים נלווים — מזהי יעד וקישור';
comment on column public.notifications.read_at is 'מתי סומנה כנקראה';
comment on column public.notifications.created_at is 'מתי נוצרה השורה';
comment on column public.notifications.pushed_at is 'מתי נשלחה לדחיפה';


comment on table public.password_reset_requests is 'בקשות איפוס סיסמה שממתינות לטיפול מפקד המגמה או מגמת הרבנות.';
comment on column public.password_reset_requests.id is 'מזהה ייחודי';
comment on column public.password_reset_requests.user_id is 'המשתמש שאליו השורה שייכת';
comment on column public.password_reset_requests.phone is 'טלפון ליצירת קשר';
comment on column public.password_reset_requests.personal_code is 'המספר האישי שהוזן בבקשה';
comment on column public.password_reset_requests.status is 'מצב הבקשה במחזור החיים';
comment on column public.password_reset_requests.handled_by is 'מי טיפל בבקשה';
comment on column public.password_reset_requests.handled_at is 'מתי טופלה';
comment on column public.password_reset_requests.note is 'הערת המשתמש';
comment on column public.password_reset_requests.created_at is 'מתי נוצרה השורה';

comment on table public.push_subscriptions is 'מנויי דחיפה לדפדפן או לטלפון, אחד לכל מכשיר.';
comment on column public.push_subscriptions.id is 'מזהה ייחודי';
comment on column public.push_subscriptions.user_id is 'המשתמש שאליו השורה שייכת';
comment on column public.push_subscriptions.endpoint is 'כתובת השירות של המכשיר';
comment on column public.push_subscriptions.p256dh is 'מפתח המכשיר';
comment on column public.push_subscriptions.auth is 'סוד המנוי';
comment on column public.push_subscriptions.created_at is 'מתי נוצרה השורה';

comment on table public.soldiers is 'רשומת חיילי המגמה — הדרגה ומי המפקד הישיר. עץ הפיקוד נבנה מכאן.';
comment on column public.soldiers.id is 'מזהה ייחודי';
comment on column public.soldiers.user_id is 'המשתמש שאליו השורה שייכת';
comment on column public.soldiers.rank is 'דרגה ברשומת החייל';
comment on column public.soldiers.commander_id is 'המפקד הישיר של החייל';
comment on column public.soldiers.photo_url is 'תמונת פרופיל';
comment on column public.soldiers.created_at is 'מתי נוצרה השורה';
comment on column public.soldiers.updated_at is 'מתי עודכנה לאחרונה';

comment on table public.training_assignments is 'מי משובץ לאיזה אימון — קצין אחד, חונכים אחדים, ומוביל אחד.';
comment on column public.training_assignments.id is 'מזהה ייחודי';
comment on column public.training_assignments.request_id is 'בקשת האימון שאליה השורה קשורה';
comment on column public.training_assignments.user_id is 'המשתמש שאליו השורה שייכת';
comment on column public.training_assignments.assignment_role is 'officer או instructor';
comment on column public.training_assignments.is_lead_instructor is 'האם זה איש הקשר של האימון';
comment on column public.training_assignments.created_at is 'מתי נוצרה השורה';

comment on table public.training_feedback is 'משוב לאחר אימון: שבעה ציונים, נקודות לשימור ולשיפור.';
comment on column public.training_feedback.id is 'מזהה ייחודי';
comment on column public.training_feedback.request_id is 'בקשת האימון שאליה השורה קשורה';
comment on column public.training_feedback.user_id is 'המשתמש שאליו השורה שייכת';
comment on column public.training_feedback.clarity is 'ציון: בהירות ההעברה (1–5)';
comment on column public.training_feedback.realism is 'ציון: ריאליזם ותיאום לשטח (1–5)';
comment on column public.training_feedback.tools is 'ציון: כלים מעשיים (1–5)';
comment on column public.training_feedback.instructor_score is 'ציון החונך — שאלת המקצועיות (1–5)';
comment on column public.training_feedback.readiness is 'ציון: מוכנות מבצעית (1–5)';
comment on column public.training_feedback.officer_score is 'ציון הקצין — שאלת ההיערכות (1–5)';
comment on column public.training_feedback.envelope is 'ציון: מעטפת האימון (1–5)';
comment on column public.training_feedback.keep is 'נקודות לשימור';
comment on column public.training_feedback.improve is 'נקודות לשיפור';
comment on column public.training_feedback.created_at is 'מתי נוצרה השורה';

comment on table public.training_requests is 'בקשות אימון. גוף הבקשה ב-request_data, והסטטוס והחתימות בעמודות.';
comment on column public.training_requests.id is 'מזהה ייחודי';
comment on column public.training_requests.user_id is 'המשתמש שאליו השורה שייכת';
comment on column public.training_requests.status is 'מצב הבקשה במחזור החיים';
comment on column public.training_requests.submitted_at is 'מתי הבקשה הוגשה';
comment on column public.training_requests.reviewed_at is 'מתי נבדקה';
comment on column public.training_requests.admin_notes is 'הערות המערכת';
comment on column public.training_requests.created_at is 'מתי נוצרה השורה';
comment on column public.training_requests.updated_at is 'מתי עודכנה לאחרונה';
comment on column public.training_requests.request_data is 'גוף הבקשה: גזרה, מקום, שעות, כוח אדם, איש קשר והערות';
comment on column public.training_requests.rejection_reason is 'סיבת הדחייה';
comment on column public.training_requests.decided_at is 'מתי התקבלה ההחלטה';
comment on column public.training_requests.decided_by is 'מי החליט';
comment on column public.training_requests.edit_reason is 'הסבר לעריכה לאחר אישור';
comment on column public.training_requests.edited_at is 'מתי נערכה הבקשה';
comment on column public.training_requests.cancellation_reason is 'סיבת הביטול';
comment on column public.training_requests.completed_at is 'מתי האימון הסתיים';
comment on column public.training_requests.closed_at is 'מתי נסגר — אחרי שהמשוב מולא';

comment on table public.users is 'משתמשי המערכת — חיילים, חונכים, קצינים, מפקד המגמה ומגמת הרבנות. מקור הזהות וההרשאה.';
comment on column public.users.id is 'מזהה ייחודי';
comment on column public.users.email is 'כתובת הכניסה — מספר אישי @maal.com';
comment on column public.users.full_name is 'שם מלא';
comment on column public.users.role is 'תפקיד במערכת: user / instructor / admin / division_admin / super_admin';
comment on column public.users.created_at is 'מתי נוצרה השורה';
comment on column public.users.updated_at is 'מתי עודכנה לאחרונה';
comment on column public.users.must_change_password is 'חובה להחליף סיסמה בכניסה הבאה';
comment on column public.users.personal_id is 'מספר אישי — מזהה הכניסה';
comment on column public.users.phone is 'טלפון ליצירת קשר';
comment on column public.users.military_rank is 'דרגה צבאית';
comment on column public.users.military_role is 'תפקיד צבאי — מה שמוצג למשתמש';
comment on column public.users.base_name is 'בסיס';
comment on column public.users.unit_symbol is 'סימול יחידה';
comment on column public.users.notifications_enabled is 'האם המשתמש מקבל התראות';
