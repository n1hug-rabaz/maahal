#!/usr/bin/python3
"""מייצר מיגרציה עם COMMENT על כל טבלה ועמודה — תיעוד הסכמה בתוך המסד."""
import json
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import BASE, SERVICE  # noqa: E402

H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE}
spec = json.loads(urllib.request.urlopen(
    urllib.request.Request(BASE + '/rest/v1/', headers=H), timeout=60).read())
defs = spec.get('definitions', {})

TABLES = {
    'users': 'משתמשי המערכת — חיילים, חונכים, קצינים, מפקד המגמה ומגמת הרבנות. מקור הזהות וההרשאה.',
    'soldiers': 'רשומת חיילי המגמה — הדרגה ומי המפקד הישיר. עץ הפיקוד נבנה מכאן.',
    'training_requests': 'בקשות אימון. גוף הבקשה ב-request_data, והסטטוס והחתימות בעמודות.',
    'training_assignments': 'מי משובץ לאיזה אימון — קצין אחד, חונכים אחדים, ומוביל אחד.',
    'training_feedback': 'משוב לאחר אימון: שבעה ציונים, נקודות לשימור ולשיפור.',
    'notifications': 'התראות משתמש — נוצרות בטריגרים במסד, נשלחות לדחיפה ומסומנות כנקראו.',
    'push_subscriptions': 'מנויי דחיפה לדפדפן או לטלפון, אחד לכל מכשיר.',
    'learning_progress': 'התקדמות בלומדה — שורה לכל יחידה שהושלמה.',
    'learning_enrollments': 'רישום לומד ללומדה: מתי התחיל, איפה עצר, ומתי סיים.',
    'exam_attempts': 'היסטוריית ניסיונות מבחן — שורה לכל ניסיון, לא רק האחרון.',
    'password_reset_requests': 'בקשות איפוס סיסמה שממתינות לטיפול מפקד המגמה או מגמת הרבנות.',
    'app_config': 'הגדרות מערכת — מפתח וערך.',
    'courses': 'קטלוג הלומדות והיקפן.',
    'order_sections': 'סעיפי רב הפקודות (מודה) — טקסט מלא וחיפוש סמנטי.',
    'exam_results_current': 'תצוגה: הניסיון האחרון של כל משתמש בכל מודול.',
    'exam_questions': 'מאגר שאלות המבחן.',
    'learning_feedback': 'דירוג הלומדה בכוכבים בסיום.',
}

COLUMNS = {
    'id': 'מזהה ייחודי',
    'user_id': 'המשתמש שאליו השורה שייכת',
    'request_id': 'בקשת האימון שאליה השורה קשורה',
    'created_at': 'מתי נוצרה השורה',
    'updated_at': 'מתי עודכנה לאחרונה',
    'status': 'מצב הבקשה במחזור החיים',
    'email': 'כתובת הכניסה — מספר אישי @maal.com',
    'full_name': 'שם מלא',
    'role': 'תפקיד במערכת: user / instructor / admin / division_admin / super_admin',
    'personal_id': 'מספר אישי — מזהה הכניסה',
    'phone': 'טלפון ליצירת קשר',
    'military_rank': 'דרגה צבאית',
    'military_role': 'תפקיד צבאי — מה שמוצג למשתמש',
    'unit_symbol': 'סימול יחידה',
    'base_name': 'בסיס',
    'notifications_enabled': 'האם המשתמש מקבל התראות',
    'must_change_password': 'חובה להחליף סיסמה בכניסה הבאה',
    'commander_id': 'המפקד הישיר של החייל',
    'rank': 'דרגה ברשומת החייל',
    'photo_url': 'תמונת פרופיל',
    'request_data': 'גוף הבקשה: גזרה, מקום, שעות, כוח אדם, איש קשר והערות',
    'submitted_at': 'מתי הבקשה הוגשה',
    'reviewed_at': 'מתי נבדקה',
    'decided_at': 'מתי התקבלה ההחלטה',
    'decided_by': 'מי החליט',
    'completed_at': 'מתי האימון הסתיים',
    'closed_at': 'מתי נסגר — אחרי שהמשוב מולא',
    'rejection_reason': 'סיבת הדחייה',
    'cancellation_reason': 'סיבת הביטול',
    'edit_reason': 'הסבר לעריכה לאחר אישור',
    'edited_at': 'מתי נערכה הבקשה',
    'admin_notes': 'הערות המערכת',
    'assignment_role': 'officer או instructor',
    'is_lead_instructor': 'האם זה איש הקשר של האימון',
    'clarity': 'ציון: בהירות ההעברה (1–5)',
    'realism': 'ציון: ריאליזם ותיאום לשטח (1–5)',
    'tools': 'ציון: כלים מעשיים (1–5)',
    'instructor_score': 'ציון החונך — שאלת המקצועיות (1–5)',
    'readiness': 'ציון: מוכנות מבצעית (1–5)',
    'officer_score': 'ציון הקצין — שאלת ההיערכות (1–5)',
    'envelope': 'ציון: מעטפת האימון (1–5)',
    'keep': 'נקודות לשימור',
    'improve': 'נקודות לשיפור',
    'type': 'סוג ההתראה',
    'title': 'כותרת ההתראה',
    'body': 'גוף ההתראה',
    'data': 'נתונים נלווים — מזהי יעד וקישור',
    'read_at': 'מתי סומנה כנקראה',
    'pushed_at': 'מתי נשלחה לדחיפה',
    'endpoint': 'כתובת השירות של המכשיר',
    'p256dh': 'מפתח המכשיר',
    'auth': 'סוד המנוי',
    'last_seen_at': 'מתי נראה לאחרונה',
    'completed': 'האם הושלם',
    'started_at': 'מתי התחיל',
    'completed_at_learning': 'מתי הושלם',
    'module_key': 'מזהה הלומדה',
    'unit_id': 'מספר היחידה בלומדה',
    'score': 'ציון המבחן (0–100)',
    'passed': 'האם עבר את הרף',
    'taken_at': 'מתי הוגש המבחן',
    'personal_code': 'המספר האישי שהוזן בבקשה',
    'handled_by': 'מי טיפל בבקשה',
    'handled_at': 'מתי טופלה',
    'note': 'הערת המשתמש',
    'value': 'ערך ההגדרה',
    'title_course': 'שם הלומדה',
    'chapters': 'מספר פרקים',
    'pass_score': 'ציון עובר',
    'is_published': 'האם פתוחה ללומדים',
    'rating': 'דירוג בכוכבים (1–5)',
    'document_id': 'מסמך הפקודה',
    'path': 'מיקום הסעיף במסמך',
    'grade': 'דרגת הסעיף',
    'order': 'סדר התצוגה',
}

SKIP = {'exam_results_current'}
lines = [
    '-- 069: תיעוד הסכמה בתוך המסד',
    '--',
    '-- כל טבלה וכל עמודה מקבלות COMMENT, כך שהמשמעות נמצאת במקום שבו',
    '-- קוראים את הסכמה — ולא רק בקוד או במסמך חיצוני.',
    '',
]

for t in sorted(defs):
    if t.startswith('pg_') or t in SKIP:
        continue
    props = defs[t].get('properties') or {}
    if t not in TABLES:
        continue
    lines.append("comment on table public.%s is '%s';" % (t, TABLES[t].replace("'", "''")))
    for col in props:
        desc = COLUMNS.get(col)
        if (t, col) in {('courses', 'title'), ('courses', 'name')}:
            desc = 'שם הלומדה'
        if col == 'completed_at':
            desc = 'מתי האימון הסתיים' if t == 'training_requests' else 'מתי הושלם'
        if not desc:
            continue
        lines.append("comment on column public.%s.%s is '%s';" % (t, col, desc.replace("'", "''")))
    lines.append('')

out = Path('/home/david/maal/supabase/migrations/069_schema_comments.sql')
out.write_text('\n'.join(lines), encoding='utf-8')
print('נכתב', out, '|', len(lines), 'שורות')
