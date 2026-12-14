"""אימות אישור, דחייה, עריכה ושיבוץ של בקשות אימון.

בודק את הכללים שנקבעו:
  * אישור מחייב קצין; חונך בלי קצין אינו אפשרי; חונכים בלי חונך מוביל אינם אפשריים.
  * דחייה מחייבת סיבה, והסיבה נשמרת.
  * מי רואה את מי שובץ: הצוות והמשובצים רואים את כולם;
    מי שהזמין רואה רק את הקצין ואת החונך המוביל.
  * קצין רואה רק אימונים שהוא משובץ אליהם.
  * עריכה: בעל הבקשה רק כשבהמתנה; הצוות גם אחרי אישור, אבל בהסבר.
"""
import json
import sys, urllib.request, urllib.error, sys, secrets
from pathlib import Path

ENV_PATH = Path(__file__).resolve().parents[2] / '.env.local'

env = {}
for line in open(ENV_PATH):
    line = line.strip()
    if '=' in line and not line.startswith('#'):
        k, v = line.split('=', 1)
        env[k] = v.strip().strip('"')

URL = env['NEXT_PUBLIC_SUPABASE_URL'].rstrip('/')
SRV = env['SUPABASE_SERVICE_ROLE_KEY']
ANON = env['NEXT_PUBLIC_SUPABASE_ANON_KEY']

OWNER = '1306562'     # משתמש רגיל — מזמין את האימון
OFFICER = '3281755'   # קצין משובץ
OFFICER2 = '8625378'  # קצין שאינו משובץ
INSTR = '9545328'     # חונך מוביל
INSTR2 = '4797502'    # חונך נוסף
COMMANDER = '1977107'  # מפקד המגמה
ok = True
created_requests = []


def call(path, payload=None, key=None, token=None, method=None):
    m = method or ('POST' if payload is not None else 'GET')
    h = {'apikey': key or ANON, 'Content-Type': 'application/json'}
    h['Authorization'] = 'Bearer ' + (token or key or ANON)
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


def denied(r, needle=None):
    if not (isinstance(r, dict) and '__err__' in r):
        return False
    return needle is None or needle in str(r)


sys.path.insert(0, str(Path(__file__).parent))
from _session import session_for as _session_for


def session(pid):
    """התחברות עם מטמון — כדי לא לחרוג מהגבלת הקצב של Supabase."""
    return _session_for(pid)


S = {}
IDS = {}
for pid in (OWNER, OFFICER, OFFICER2, INSTR, INSTR2, COMMANDER):
    tok, uid = session(pid)
    S[pid] = tok
    IDS[pid] = uid
print('✓ סשנים אמיתיים לכל התפקידים\n')


def rpc(pid, fn, payload):
    return call('/rest/v1/rpc/' + fn, payload, key=ANON, token=S[pid])


def rpc_srv(fn, payload):
    return call('/rest/v1/rpc/' + fn, payload, key=SRV)


def make_request(status='pending'):
    """יוצר בקשת אימון בדיקה בבעלות המשתמש הרגיל"""
    data = {'trainingIds': [1], 'times': [{'date': '2026-11-01', 'startTime': '06:00', 'endTime': '20:00'}],
            'unitCode': 'בדיקה 1', 'zone': 'center', 'locationType': 'mal',
            'forceSize': {'commanders': 1, 'soldiers': 2}}
    r = call('/rest/v1/training_requests',
             {'user_id': IDS[OWNER], 'status': status, 'request_data': data},
             key=SRV)
    if isinstance(r, list) and r:
        created_requests.append(r[0]['id'])
        return r[0]['id']
    # אם אין Prefer=return=representation
    got = call(f"/rest/v1/training_requests?select=id&user_id=eq.{IDS[OWNER]}&order=created_at.desc&limit=1", key=SRV)
    rid = got[0]['id']
    created_requests.append(rid)
    return rid


try:
    print('--- הכנה: בקשת אימון אחת ---')
    RID = make_request()
    check('הבקשה נוצרה', bool(RID))

    print('\n--- אישור: שערי חובה ---')
    check('אישור בלי קצין נחסם',
          denied(rpc(COMMANDER, 'approve_training',
                     {'p_request_id': RID, 'p_officer_id': None}), 'קצין'), 'עבר')
    check('אישור עם חונך כקצין נחסם',
          denied(rpc(COMMANDER, 'approve_training',
                     {'p_request_id': RID, 'p_officer_id': IDS[INSTR]}), 'אינו קצין'))
    check('חונכים בלי חונך מוביל נחסמים',
          denied(rpc(COMMANDER, 'approve_training',
                     {'p_request_id': RID, 'p_officer_id': IDS[OFFICER],
                      'p_instructor_ids': [IDS[INSTR], IDS[INSTR2]]}), 'מוביל'))
    check('חונך מוביל שאינו בין המשובצים נחסם',
          denied(rpc(COMMANDER, 'approve_training',
                     {'p_request_id': RID, 'p_officer_id': IDS[OFFICER],
                      'p_instructor_ids': [IDS[INSTR]], 'p_lead_instructor_id': IDS[INSTR2]}), 'מוביל'))
    check('קצין אינו מאשר',
          denied(rpc(OFFICER, 'approve_training',
                     {'p_request_id': RID, 'p_officer_id': IDS[OFFICER]}), 'אין הרשאה'))
    check('משתמש רגיל אינו מאשר',
          denied(rpc(OWNER, 'approve_training',
                     {'p_request_id': RID, 'p_officer_id': IDS[OFFICER]}), 'אין הרשאה'))

    print('\n--- אישור תקין: קצין אחד + שני חונכים, וראשון מוביל ---')
    r = rpc(COMMANDER, 'approve_training', {
        'p_request_id': RID, 'p_officer_id': IDS[OFFICER],
        'p_instructor_ids': [IDS[INSTR], IDS[INSTR2]], 'p_lead_instructor_id': IDS[INSTR]})
    check('האישור עבר', not denied(r), r)

    row = call(f'/rest/v1/training_requests?select=status,decided_at,decided_by&id=eq.{RID}', key=SRV)[0]
    check('הסטטוס approved', row['status'] == 'approved', row)
    check('מי אישר נרשם', row['decided_by'] == IDS[COMMANDER])
    asg = call(f'/rest/v1/training_assignments?select=user_id,assignment_role,is_lead_instructor&request_id=eq.{RID}', key=SRV)
    check('נוצרו 3 שיבוצים', len(asg) == 3, asg)
    check('קצין אחד בדיוק', sum(1 for a in asg if a['assignment_role'] == 'officer') == 1)
    check('חונך מוביל אחד בדיוק', sum(1 for a in asg if a['is_lead_instructor']) == 1)
    check('המוביל הוא החונך שנבחר',
          [a['user_id'] for a in asg if a['is_lead_instructor']] == [IDS[INSTR]])

    print('\n--- מי רואה את מי שובץ ---')
    def visible(pid):
        r = call('/rest/v1/rpc/training_assignments_visible', {'p_request_ids': [RID]},
                 key=ANON, token=S[pid])
        return sorted(x['personal_id'] for x in r) if isinstance(r, list) else r

    v_owner = visible(OWNER)
    check('מי שהזמין רואה קצין + חונך מוביל בלבד',
          v_owner == sorted([OFFICER, INSTR]), v_owner)
    v_cmd = visible(COMMANDER)
    check('מפקד המגמה רואה את כולם',
          v_cmd == sorted([OFFICER, INSTR, INSTR2]), v_cmd)
    v_off = visible(OFFICER)
    check('הקצין המשובץ רואה את כולם',
          v_off == sorted([OFFICER, INSTR, INSTR2]), v_off)
    v_ins = visible(INSTR2)
    check('החונך המשובץ רואה את כולם',
          v_ins == sorted([OFFICER, INSTR, INSTR2]), v_ins)
    v_out = visible(OFFICER2)
    check('קצין שאינו משובץ לא רואה דבר', v_out == [], v_out)

    print('\n--- מי רואה את הבקשה עצמה ---')
    def sees(pid):
        r = call(f'/rest/v1/training_requests?select=id&id=eq.{RID}', key=ANON, token=S[pid])
        return isinstance(r, list) and len(r) == 1

    check('מי שהזמין רואה', sees(OWNER))
    check('מפקד המגמה רואה', sees(COMMANDER))
    check('הקצין המשובץ רואה', sees(OFFICER))
    check('החונך המשובץ רואה', sees(INSTR2))
    check('קצין שאינו משובץ לא רואה', not sees(OFFICER2))
    def n_visible(pid):
        r = call('/rest/v1/training_requests?select=id', key=ANON, token=S[pid])
        return len(r) if isinstance(r, list) else r
    check('קצין רואה פחות בקשות ממפקד המגמה',
          n_visible(OFFICER2) < n_visible(COMMANDER), f"{n_visible(OFFICER2)} מול {n_visible(COMMANDER)}")

    print('\n--- עריכה ---')
    new_data = {'trainingIds': [2], 'times': [{'date': '2026-11-05', 'startTime': '07:00', 'endTime': '15:00'}],
                'unitCode': 'בדיקה 1', 'zone': 'north', 'locationType': 'other', 'locationOther': 'בסיס'}
    r = rpc(OWNER, 'update_training_request',
            {'p_request_id': RID, 'p_request_data': new_data})
    check('מי שהזמין אינו עורך אחרי אישור', denied(r), r)
    r = rpc(COMMANDER, 'update_training_request',
            {'p_request_id': RID, 'p_request_data': new_data})
    check('הצוות לא עורך אימון מאושר בלי הסבר', denied(r, 'הסבר'), r)
    r = rpc(COMMANDER, 'update_training_request',
            {'p_request_id': RID, 'p_request_data': new_data, 'p_reason': 'שינוי מועד לבקשת היחידה'})
    check('הצוות עורך אימון מאושר בהסבר', not denied(r), r)
    after = call(f'/rest/v1/training_requests?select=request_data,edit_reason,edited_at&id=eq.{RID}', key=SRV)[0]
    check('הנתונים עודכנו', after['request_data'].get('zone') == 'north', after['request_data'])
    check('ההסבר נשמר', after['edit_reason'] == 'שינוי מועד לבקשת היחידה', after.get('edit_reason'))
    check('השיבוץ לא נפגע מעריכה',
          len(call(f'/rest/v1/training_assignments?select=id&request_id=eq.{RID}', key=SRV)) == 3)

    print('\n--- עריכה של בקשה בהמתנה ---')
    RID2 = make_request('pending')
    r = rpc(OWNER, 'update_training_request',
            {'p_request_id': RID2, 'p_request_data': new_data})
    check('מי שהזמין עורך כל עוד בהמתנה', not denied(r), r)

    print('\n--- דחייה מחייבת סיבה ---')
    check('דחייה בלי סיבה נחסמת',
          denied(rpc(COMMANDER, 'reject_training', {'p_request_id': RID2, 'p_reason': ''}), 'סיבת דחייה'))
    check('דחייה עם רווחים בלבד נחסמת',
          denied(rpc(COMMANDER, 'reject_training', {'p_request_id': RID2, 'p_reason': '   '}), 'סיבת דחייה'))
    check('קצין אינו דוחה',
          denied(rpc(OFFICER, 'reject_training', {'p_request_id': RID2, 'p_reason': 'לא מתאים'}), 'אין הרשאה'))

    r = rpc(COMMANDER, 'reject_training',
            {'p_request_id': RID2, 'p_reason': 'אין זמינות מדריכים בתאריך המבוקש'})
    check('דחייה עם סיבה עברה', not denied(r), r)
    rej = call(f'/rest/v1/training_requests?select=status,rejection_reason&id=eq.{RID2}', key=SRV)[0]
    check('הסטטוס rejected', rej['status'] == 'rejected', rej)
    check('הסיבה נשמרה', rej['rejection_reason'] == 'אין זמינות מדריכים בתאריך המבוקש', rej)

    print('\n--- דחייה מבטלת שיבוץ ---')
    RID3 = make_request()
    rpc(COMMANDER, 'approve_training', {'p_request_id': RID3, 'p_officer_id': IDS[OFFICER]})
    check('אושר עם קצין בלבד (בלי חונכים)', 
          len(call(f'/rest/v1/training_assignments?select=id&request_id=eq.{RID3}', key=SRV)) == 1)
    rpc(COMMANDER, 'reject_training', {'p_request_id': RID3, 'p_reason': 'בוטל'})
    check('אחרי דחייה אין שיבוצים',
          len(call(f'/rest/v1/training_assignments?select=id&request_id=eq.{RID3}', key=SRV)) == 0)

    print('\n--- כתיבה ישירה לטבלת השיבוצים חסומה ---')
    direct = call('/rest/v1/training_assignments',
                  {'request_id': RID, 'user_id': IDS[OFFICER2], 'assignment_role': 'officer'},
                  key=ANON, token=S[COMMANDER])
    check('אין כתיבה ישירה מהדפדפן', isinstance(direct, dict) and '__err__' in direct, direct)

finally:
    print('\n--- ניקוי ---')
    for rid in created_requests:
        call(f'/rest/v1/training_requests?id=eq.{rid}', method='DELETE', key=SRV)
    # מאמתים שרק בקשות הבדיקה נמחקו — בקשות אמיתיות של משתמשים אינן נוגעות
    remaining = []
    for rid in created_requests:
        r = call(f'/rest/v1/training_requests?select=id&id=eq.{rid}', key=SRV)
        if isinstance(r, list) and r:
            remaining.append(rid)
    check('כל בקשות הבדיקה נמחקו', not remaining, remaining)
    # בודקים רק שיבוצים של בקשות הבדיקה. בקשות אמיתיות של משתמשים הן לא יתומות.
    orphan = []
    for rid in created_requests:
        rows = call(f'/rest/v1/training_assignments?select=id&request_id=eq.{rid}', key=SRV)
        if isinstance(rows, list):
            orphan += rows
    check('לא נותרו שיבוצים יתומים מבקשות הבדיקה', not orphan, orphan)

print('\n===== תוצאה:', 'הכל עבר ✓' if ok else 'יש כשלים ✗', '=====')
sys.exit(0 if ok else 1)
