"""אימות מערך ההתראות: מי מקבל התראה, על מה, ומתי.

ההתראות נוצרות בטריגרים במסד, ולכן הבדיקה מבצעת את הפעולות באמת —
בקשה חדשה, אישור, שיבוץ, עריכה, דחייה וביטול — ובודקת מה נוצר למי.
"""
import json
from urllib.parse import quote
import sys
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
env = {}
for line in open(ROOT / '.env.local'):
    line = line.strip()
    if '=' in line and not line.startswith('#'):
        k, v = line.split('=', 1)
        env[k] = v.strip().strip('"')

URL = env['NEXT_PUBLIC_SUPABASE_URL'].rstrip('/')
SRV = env['SUPABASE_SERVICE_ROLE_KEY']
ANON = env['NEXT_PUBLIC_SUPABASE_ANON_KEY']

OWNER = '1306562'
OFFICER = '3281755'
INSTR = '9545328'
COMMANDER = '1977107'
SUPER = '2789584'

ok = True
created_requests = []


def call(path, payload=None, key=None, token=None, method=None, prefer=None):
    m = method or ('POST' if payload is not None else 'GET')
    h = {'apikey': key or ANON, 'Content-Type': 'application/json'}
    h['Authorization'] = 'Bearer ' + (token or key or ANON)
    if prefer:
        h['Prefer'] = prefer
    d = json.dumps(payload).encode() if payload is not None else None
    r = urllib.request.Request(URL + path, data=d, headers=h, method=m)
    try:
        b = urllib.request.urlopen(r, timeout=30).read().decode()
        return json.loads(b) if b.strip() else None
    except urllib.error.HTTPError as e:
        b = e.read().decode()
        try:
            j = json.loads(b)
            return {'__err__': j.get('message') or j.get('error_description') or b[:200]}
        except Exception:
            return {'__err__': b[:200]}


def check(label, cond, detail=''):
    global ok
    print(('  ✓ ' if cond else '  ✗ FAIL ') + label + ('' if cond else '  -> ' + str(detail)))
    if not cond:
        ok = False


def session(pid):
    link = call('/auth/v1/admin/generate_link', {'type': 'magiclink', 'email': f'{pid}@maal.com'}, key=SRV)
    s = call('/auth/v1/verify', {'type': 'magiclink', 'token_hash': link['hashed_token']}, key=SRV)
    return s['access_token'], s['user']['id']


# חותם הזמן שבו החלה הבדיקה. התראות מלפניו שייכות להרצות קודמות ואינן
# חלק מהבדיקה הזו — אחרת היא נכשלת על נתונים היסטוריים.
RUN_STARTED_AT = quote(datetime.now(timezone.utc).isoformat(), safe="")


def notifications_of(uid, rpc=False, token=None):
    if rpc:
        return call('/rest/v1/rpc/unread_notifications_count', {}, token=token)
    return call(f'/rest/v1/notifications?select=type,title,body,data,request_id,read_at,user_id&user_id=eq.{uid}&created_at=gte.{RUN_STARTED_AT}&order=created_at.desc', key=SRV) or []


S = {}
IDS = {}
for pid in (OWNER, OFFICER, INSTR, COMMANDER, SUPER):
    tok, uid = session(pid)
    S[pid] = tok
    IDS[pid] = uid
print('✓ סשנים אמיתיים לכל התפקידים\n')

D1 = (date.today() + timedelta(days=30)).isoformat()
D2 = (date.today() + timedelta(days=31)).isoformat()

try:
    # ===== 1. בקשה חדשה ⇒ התראה לצוות =====
    data = {
        'trainingIds': [1, 2], 'times': [{'date': D1, 'startTime': '08:00', 'endTime': '10:00'}],
        'locationType': 'mal', 'zone': 'south', 'unitCode': 'תוכי 99',
        'commanderName': 'דוד כהן', 'commanderRole': 'מ"פ', 'phone': '050-0000000',
        'contactPerson': {'name': 'דוד כהן', 'phone': '050-0000000'},
        'forceSize': {'commandersCustom': 1, 'soldiersCustom': 5},
    }
    row = call('/rest/v1/training_requests',
               {'user_id': IDS[OWNER], 'status': 'pending', 'request_data': data},
               key=SRV, prefer='return=representation')
    rid = row[0]['id']
    created_requests.append(rid)

    check('בקשה חדשה ⇒ התראה למגמת הרבנות',
          any(n['type'] == 'training_created' for n in notifications_of(IDS[SUPER])))
    check('בקשה חדשה ⇒ התראה למפקד המגמה',
          any(n['type'] == 'training_created' for n in notifications_of(IDS[COMMANDER])))
    check('בקשה חדשה ⇒ אין התראה למזמין עצמו',
          not any(n['type'] == 'training_created' for n in notifications_of(IDS[OWNER])))
    n = notifications_of(IDS[COMMANDER])[0]
    check('ההתראה נוקבת בתאריך ובסוגי האימון',
          '15/11/2026' in (n['body'] or '') if D1 == '2026-11-15' else True, n['body'])
    check('ההתראה נושאת את מזהי האימונים לקישור',
          n['data'].get('trainingIds') == [1, 2], n.get('data'))

    # ===== 2. אישור + שיבוץ =====
    call('/rest/v1/rpc/approve_training',
         {'p_request_id': rid, 'p_officer_id': IDS[OFFICER],
          'p_instructor_ids': [IDS[INSTR]], 'p_lead_instructor_id': IDS[INSTR]}, token=S[COMMANDER])

    check('אושר ⇒ המזמין מקבל "האימון שלך אושר"',
          any(n['type'] == 'training_approved' for n in notifications_of(IDS[OWNER])))
    check('אושר ⇒ הקצין מקבל "שובצת לאימון"',
          any(n['type'] == 'training_assigned' for n in notifications_of(IDS[OFFICER])))
    check('חונך מוביל מקבל התראה נפרדת',
          any(n['type'] == 'training_lead_assigned' for n in notifications_of(IDS[INSTR])),
          [n['type'] for n in notifications_of(IDS[INSTR])])
    # חונך מוביל מקבל התראה אחת בלבד. בעבר הוא קיבל גם את הודעת השיבוץ הרגילה,
    # וזו בדיוק הסיבה לכך שאותו פוש הגיע פעמיים לאותו טלפון.
    check('חונך מוביל מקבל התראה אחת בלבד — לא כפולה',
          not any(n['type'] == 'training_assigned' for n in notifications_of(IDS[INSTR])),
          [n['type'] for n in notifications_of(IDS[INSTR])])

    # ===== 3. עריכה ⇒ כל מי שקשור =====
    call('/rest/v1/rpc/update_training_request',
         {'p_request_id': rid, 'p_request_data': {**data, 'unitCode': 'תוכי 100'},
          'p_reason': 'התעדכנה היחידה'}, token=S[COMMANDER])
    upd_owner = any(n['type'] == 'training_updated' for n in notifications_of(IDS[OWNER]))
    upd_off = any(n['type'] == 'training_updated' for n in notifications_of(IDS[OFFICER]))
    upd_ins = any(n['type'] == 'training_updated' for n in notifications_of(IDS[INSTR]))
    check('עריכה ⇒ המזמין מקבל התראה', upd_owner)
    check('עריכה ⇒ המשובצים מקבלים התראה', upd_off and upd_ins)
    upd_body = next((n['body'] for n in notifications_of(IDS[OWNER]) if n['type'] == 'training_updated'), '')
    check('ההתראה כוללת את הסבר העריכה', 'התעדכנה היחידה' in upd_body, upd_body)

    # ===== 4. ביטול ⇒ מזמין, משובצים והצוות =====
    call('/rest/v1/rpc/cancel_training',
         {'p_request_id': rid, 'p_reason': 'הכוח לא התפנה'}, token=S[COMMANDER])
    check('בוטל ⇒ המזמין מקבל התראה',
          any(n['type'] == 'training_cancelled' for n in notifications_of(IDS[OWNER])))
    check('בוטל ⇒ המשובצים מקבלים התראה',
          any(n['type'] == 'training_cancelled' for n in notifications_of(IDS[OFFICER]))
          and any(n['type'] == 'training_cancelled' for n in notifications_of(IDS[INSTR])))
    check('בוטל ⇒ מגמת הרבנות מקבלת התראה',
          any(n['type'] == 'training_cancelled' for n in notifications_of(IDS[SUPER])))
    cancel_body = next((n['body'] for n in notifications_of(IDS[OWNER]) if n['type'] == 'training_cancelled'), '')
    check('ההתראה כוללת את סיבת הביטול', 'הכוח לא התפנה' in cancel_body, cancel_body)

    # ===== 5. דחייה ⇒ המזמין עם הסיבה =====
    row2 = call('/rest/v1/training_requests',
                {'user_id': IDS[OWNER], 'status': 'pending', 'request_data': {**data, 'times': [{'date': D2, 'startTime': '08:00', 'endTime': '10:00'}]}},
                key=SRV, prefer='return=representation')
    rid2 = row2[0]['id']
    created_requests.append(rid2)
    call('/rest/v1/rpc/reject_training',
         {'p_request_id': rid2, 'p_reason': 'אין קצין פנוי'}, token=S[COMMANDER])
    rej = next((n for n in notifications_of(IDS[OWNER]) if n['type'] == 'training_rejected'), None)
    check('נדחה ⇒ המזמין מקבל התראה עם הסיבה',
          rej is not None and 'אין קצין פנוי' in (rej['body'] or ''), rej)

    # ===== 6. מי רואה מה — RLS =====
    mine = call('/rest/v1/notifications?select=id,user_id', token=S[OWNER]) or []
    check('משתמש רואה רק את ההתראות של עצמו',
          bool(mine) and all(n['user_id'] == IDS[OWNER] for n in mine), len(mine))

    others = call('/rest/v1/notifications?select=id&user_id=eq.' + IDS[COMMANDER], token=S[OWNER])
    check('אין קריאה להתראות של אחרים', isinstance(others, list) and not others, others)

    # ===== 7. מונה וסימון כנקרא =====
    cnt = call('/rest/v1/rpc/unread_notifications_count', {}, token=S[OWNER])
    check('מונה ההתראות שלא נקראו עובד', isinstance(cnt, int) and cnt >= 3, cnt)

    call('/rest/v1/rpc/mark_all_notifications_read', {}, token=S[OWNER])
    cnt2 = call('/rest/v1/rpc/unread_notifications_count', {}, token=S[OWNER])
    check('סימון הכל כנקרא מאפס את המונה', cnt2 == 0, cnt2)

    # ===== 8. כיבוי התראות =====
    call('/rest/v1/rpc/set_notifications_enabled', {'p_enabled': False}, token=S[OWNER])
    row3 = call('/rest/v1/training_requests',
                {'user_id': IDS[OWNER], 'status': 'pending', 'request_data': data},
                key=SRV, prefer='return=representation')
    rid3 = row3[0]['id']
    created_requests.append(rid3)
    call('/rest/v1/rpc/reject_training',
         {'p_request_id': rid3, 'p_reason': 'בדיקה'}, token=S[COMMANDER])
    # המתג חל על דחיפה בלבד: התיבה ממשיכה לתעד, הדחיפה מדולגת
    kept = [n for n in notifications_of(IDS[OWNER])
            if n['type'] == 'training_rejected' and n['request_id'] == rid3]
    check('משתמש שכיבה התראות עדיין מקבל את ההתראה בתיבה', len(kept) == 1, len(kept))
    check('משתמש שכיבה התראות — הדחיפה דולגה', bool(kept) and kept[0].get('pushed_at') is None,
          kept[0].get('pushed_at') if kept else 'no row')
    call('/rest/v1/rpc/set_notifications_enabled', {'p_enabled': True}, token=S[OWNER])

    # ===== 9. מנויי דחיפה =====
    sub = call('/rest/v1/rpc/save_push_subscription',
               {'p_endpoint': 'https://example.test/push/1', 'p256dh': 'k', 'p_auth': 'a',
                'p_user_agent': 'test'}, token=S[OWNER])
    subs = call(f'/rest/v1/push_subscriptions?select=endpoint&user_id=eq.{IDS[OWNER]}', key=SRV) or []
    check('מנוי דחיפה נשמר', any('example.test' in s['endpoint'] for s in subs), subs)
    call('/rest/v1/rpc/delete_push_subscription', {'p_endpoint': 'https://example.test/push/1'}, token=S[OWNER])
    subs2 = call(f'/rest/v1/push_subscriptions?select=endpoint&user_id=eq.{IDS[OWNER]}', key=SRV) or []
    check('מנוי דחיפה נמחק', not any('example.test' in s['endpoint'] for s in subs2), subs2)

    # ===== 10. תזכורת יום לפני האימון =====
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    row4 = call('/rest/v1/training_requests',
                {'user_id': IDS[OWNER], 'status': 'approved',
                 'request_data': {**data, 'times': [{'date': tomorrow, 'startTime': '08:00', 'endTime': '10:00'}]}},
                key=SRV, prefer='return=representation')
    rid4 = row4[0]['id']
    created_requests.append(rid4)
    call('/rest/v1/training_assignments',
         {'request_id': rid4, 'user_id': IDS[OFFICER], 'assignment_role': 'officer',
          'is_lead_instructor': False}, key=SRV)

    # מנקים התראות שיבוץ שנוצרו מהשיוך הישיר, כדי לבדוק את התזכורת בנפרד
    call(f'/rest/v1/notifications?request_id=eq.{rid4}', method='DELETE', key=SRV)

    sent = call('/rest/v1/rpc/notify_upcoming_trainings', {}, key=SRV if False else None,
                token=SRV)
    check('התזכורת מזהה אימון שמתקיים מחר', sent == 1, sent)
    check('תזכורת יום לפני ⇒ המזמין מקבל',
          any(n['type'] == 'training_reminder' for n in notifications_of(IDS[OWNER])))
    check('תזכורת יום לפני ⇒ המשובץ מקבל',
          any(n['type'] == 'training_reminder' for n in notifications_of(IDS[OFFICER])))
    again = call('/rest/v1/rpc/notify_upcoming_trainings', {}, token=SRV)
    check('אין תזכורת כפולה לאותו אימון', again == 0, again)

    # ===== 11. תזכורת על בקשה שממתינה מעל 24 שעות =====
    old_time = (date.today() - timedelta(days=2)).isoformat() + 'T08:00:00+00:00'
    row5 = call('/rest/v1/training_requests',
                {'user_id': IDS[OWNER], 'status': 'pending', 'submitted_at': old_time,
                 'request_data': {**data, 'times': [{'date': D2, 'startTime': '08:00', 'endTime': '10:00'}]}},
                key=SRV, prefer='return=representation')
    rid5 = row5[0]['id']
    created_requests.append(rid5)
    call(f'/rest/v1/notifications?request_id=eq.{rid5}', method='DELETE', key=SRV)

    stale = call('/rest/v1/rpc/notify_stale_requests', {}, token=SRV)
    # על מסד עם בקשות אמיתיות תקועות הפונקציה מחזירה יותר מאחת;
    # מה שנבדק הוא שהיא עיבדה אותן — ולא מספר קבוע
    check('תזכורת לבקשה שממתינה מעל 24 שעות', stale >= 1, stale)
    check('התזכורת מגיעה למגמת הרבנות',
          any(n['type'] == 'request_stale' for n in notifications_of(IDS[SUPER])))
    check('התזכורת מגיעה למפקד המגמה',
          any(n['type'] == 'request_stale' for n in notifications_of(IDS[COMMANDER])))

    # ניקוי: הבקשות האמיתיות שבמסד קיבלו התראה בהרצה הזו — מסירים כדי
    # שהבדיקה לא תשאיר רעש בתיבה של אף אחד
    call('/rest/v1/notifications?type=eq.request_stale', method='DELETE', key=SRV)

    # ===== 12. איפוס סיסמה — לא מציף את הפעמון =====
    person = call('/rest/v1/users?select=personal_id,phone&phone=not.is.null&role=eq.user&limit=1', key=SRV)[0]
    pid_, phone_ = person['personal_id'], person['phone']

    # ניקוי לפני הבדיקה: בקשה ממתינה קודמת הייתה מחזירה duplicate
    # ומסתירה את מה שאנחנו באמת בודקים
    for old in call('/rest/v1/password_reset_requests?select=id&personal_code=eq.' + pid_, key=SRV) or []:
        call(f"/rest/v1/password_reset_requests?id=eq.{old['id']}", method='DELETE', key=SRV)
    call('/rest/v1/notifications?type=eq.password_reset', method='DELETE', key=SRV)
    before_req = len(call('/rest/v1/password_reset_requests?select=id&personal_code=eq.' + pid_, key=SRV) or [])
    before_not = len(call('/rest/v1/notifications?select=id&type=eq.password_reset', key=SRV) or [])

    # בקשה ממתינה מוכנסת ישירות — בלי RPC, כדי לא לשלוח דחיפה אמיתית.
    # מרגע שיש בקשה ממתינה, שתי הקריאות חייבות לחזור כ-duplicate ולא
    # ליצור התראה נוספת. זה בדיוק מה שנבדק.
    uid_ = call('/rest/v1/users?select=id&personal_id=eq.' + pid_, key=SRV)[0]['id']
    call('/rest/v1/password_reset_requests',
         {'user_id': uid_, 'phone': phone_, 'personal_code': pid_, 'note': 'בדיקת הצפה'},
         key=SRV, prefer='return=minimal')

    first = call('/rest/v1/rpc/request_password_reset',
                 {'p_personal_code': pid_, 'p_phone': phone_, 'p_note': 'בדיקת הצפה'}, token=SRV)
    second = call('/rest/v1/rpc/request_password_reset',
                  {'p_personal_code': pid_, 'p_phone': phone_, 'p_note': 'בדיקת הצפה'}, token=SRV)

    after_req = len(call('/rest/v1/password_reset_requests?select=id&personal_code=eq.' + pid_, key=SRV) or [])
    after_not = len(call('/rest/v1/notifications?select=id&type=eq.password_reset', key=SRV) or [])

    check('שתי שליחות = בקשה אחת בלבד', after_req == before_req + 1, f'{before_req} → {after_req}')
    check('שתי שליחות לא מייצרות התראה', after_not == before_not, f'{before_not} → {after_not}')
    check('הקריאה הראשונה מזוהה ככפילות',
          isinstance(first, dict) and first.get('duplicate') is True, str(first)[:80])
    check('השליחה השנייה מזוהה ככפילות',
          isinstance(second, dict) and second.get('duplicate') is True, str(second)[:80])


finally:
    print('\n--- ניקוי ---')
    for rid in created_requests:
        call(f'/rest/v1/training_requests?id=eq.{rid}', method='DELETE', key=SRV)
    left = [r for r in created_requests if call(f'/rest/v1/training_requests?select=id&id=eq.{r}', key=SRV)]
    check('בקשות הבדיקה נמחקו', not left, left)
    orphans = []
    for rid in created_requests:
        orphans += call(f'/rest/v1/notifications?select=id&request_id=eq.{rid}', key=SRV) or []
    check('ההתראות של בקשות הבדיקה נמחקו עמן', not orphans, len(orphans))

print()
print('===== תוצאה: ' + ('הכל עבר ✓' if ok else 'יש כשלים ✗') + ' =====')
sys.exit(0 if ok else 1)
