"""E2E למטריצת ההרשאות החדשה — מתחבר ככל תפקיד ומנסה לפעול מחוץ לתחום שלו.

כל הפעולות ה"מותרות" הן no-op (אותם ערכים בדיוק), כדי לא לשנות נתונים אמיתיים.
"""
import json, urllib.request, urllib.error, sys

from pathlib import Path

# קורא את משתני הסביבה מתיקיית הפרויקט, בלי תלות במיקום הסקריפט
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
ok = True

SUPER = '2789584'      # מגמת הרבנות
COMMANDER = '1977107'  # רועי בואזיזה — מפקד המגמה
OFFICER = '3281755'    # יואב צבע — קצין
OFFICER2 = '8625378'   # אושרי — קצין
INSTR = '9545328'      # שלום כהן — חייל
PLAIN = '1306562'      # שלום כהן — משתמש רגיל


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
            return {'__err__': j.get('message') or j.get('error_description') or b[:160]}
        except Exception:
            return {'__err__': b[:160]}


def session(pid):
    link = call('/auth/v1/admin/generate_link', {'type': 'magiclink', 'email': f'{pid}@maal.com'}, key=SRV)
    if isinstance(link, dict) and '__err__' in link:
        print('FAIL link', pid, link); sys.exit(1)
    s = call('/auth/v1/verify', {'type': 'magiclink', 'token_hash': link['hashed_token']}, key=SRV)
    return s['access_token'], s['user']['id']


# מספר המשתמשים נגזר מהמסד ולא ממספר קבוע — ספירת נתוני הדגמה משתנה.
def total_users() -> int:
    return len(call('/rest/v1/users?select=id', key=SRV) or [])


TOTAL_USERS = total_users()

SESS = {}
for pid in (SUPER, COMMANDER, OFFICER, OFFICER2, INSTR):
    tok, uid = session(pid)
    SESS[pid] = (tok, uid)
print('✓ התחברות כארבעה תפקידים\n')


def rows(pid, table, select='*'):
    r = call(f'/rest/v1/{table}?select={select}', key=ANON, token=SESS[pid][0])
    if isinstance(r, dict) and '__err__' in r:
        return r
    return len(r)


def rpc(pid, name, payload):
    return call('/rest/v1/rpc/' + name, payload, key=ANON, token=SESS[pid][0])


def check(label, cond, detail=''):
    global ok
    print(('  ✓ ' if cond else '  ✗ FAIL ') + label + ('' if cond else '  -> ' + str(detail)))
    if not cond:
        ok = False


def denied(r):
    return isinstance(r, dict) and '__err__' in r


# ---- מצב התפקידים אחרי המיגרציה ----
print('--- קודי התפקידים ב-DB ---')
users = call('/rest/v1/users?select=personal_id,full_name,role&order=created_at.asc', key=SRV)
got = {u['personal_id']: u['role'] for u in users}
expect = {SUPER: 'super_admin', COMMANDER: 'division_admin', OFFICER: 'admin',
          OFFICER2: 'admin', INSTR: 'instructor', PLAIN: 'user'}
for pid, exp in expect.items():
    check(f'{pid} = {exp}', got.get(pid) == exp, got.get(pid))
print()

# ---- עזר: ערכי היעד המדויקים (no-op) ----
sol = call('/rest/v1/soldiers?select=id,user_id,rank,commander_id&user_id=in.('
           + ','.join(SESS[p][1] for p in (COMMANDER, OFFICER, OFFICER2, INSTR)) + ')', key=SRV)
byuid = {s['user_id']: s for s in sol}
usrs = call('/rest/v1/users?select=id,full_name,personal_id,phone,role,military_role&id=in.('
            + ','.join(s['user_id'] for s in sol) + ')', key=SRV)
uinfo = {u['id']: u for u in usrs}


def noop_soldier_payload(uid):
    s = byuid[uid]
    u = uinfo[uid]
    return {
        'p_soldier_id': s['id'], 'p_full_name': u['full_name'], 'p_personal_id': u['personal_id'],
        'p_phone': u['phone'], 'p_rank': s['rank'], 'p_role': u['role'],
        'p_commander_id': s['commander_id'], 'p_military_role': u['military_role'],
    }


# ---- 0) anon: המפתח הגלוי בדפדפן לא רואה כלום ----
print('--- anon (המפתח הגלוי בדפדפן) ---')
anon_u = call('/rest/v1/users?select=id', key=ANON)
anon_s = call('/rest/v1/soldiers?select=id', key=ANON)
check('anon לא קורא משתמשים',
      (isinstance(anon_u, list) and len(anon_u) == 0) or denied(anon_u), anon_u)
check('anon לא קורא חיילים',
      (isinstance(anon_s, list) and len(anon_s) == 0) or denied(anon_s), anon_s)
print()

# ---- 1) מגמת הרבנות ----
print('--- מגמת הרבנות (super_admin) ---')
check('רואה את כל המשתמשים', rows(SUPER, 'users') == TOTAL_USERS, (rows(SUPER, 'users'), TOTAL_USERS))
check('רואה את כל החיילים', rows(SUPER, 'soldiers') == 7, rows(SUPER, 'soldiers'))
r = rpc(SUPER, 'admin_update_soldier', noop_soldier_payload(SESS[COMMANDER][1]))
check('רשאי לערוך את מפקד המגמה', not denied(r), r)
r = rpc(SUPER, 'admin_update_user', {
    'p_user_id': uinfo[SESS[COMMANDER][1]]['id'], 'p_full_name': uinfo[SESS[COMMANDER][1]]['full_name'],
    'p_personal_id': uinfo[SESS[COMMANDER][1]]['personal_id'], 'p_unit_symbol': 'המרכז לאימונים לוגיסטיים',
    'p_military_rank': 'רב סרן', 'p_military_role': uinfo[SESS[COMMANDER][1]]['military_role'],
    'p_phone': uinfo[SESS[COMMANDER][1]]['phone'], 'p_role': 'user'})
print('    (המרת מפקד מגמה למשתמש רגיל — צריכה להיות חסומה ע"י שער התפקידים)')
check('admin_update_user לא מאפשר להחליף תפקיד מגמה', denied(r), r)
print()

# ---- 2) מפקד המגמה ----
print('--- מפקד המגמה (division_admin) ---')
check('רואה את כל המשתמשים', rows(COMMANDER, 'users') == TOTAL_USERS, (rows(COMMANDER, 'users'), TOTAL_USERS))
check('רואה את כל החיילים', rows(COMMANDER, 'soldiers') == 7, rows(COMMANDER, 'soldiers'))
r = rpc(COMMANDER, 'admin_update_soldier', noop_soldier_payload(SESS[INSTR][1]))
check('רשאי לערוך חייל', not denied(r), r)
r = rpc(COMMANDER, 'admin_update_soldier', noop_soldier_payload(SESS[OFFICER][1]))
check('רשאי לערוך קצין', not denied(r), r)
r = rpc(COMMANDER, 'admin_update_soldier', noop_soldier_payload(SESS[COMMANDER][1]))
check('חסום מלערוך את עצמו', denied(r), r)
r = rpc(COMMANDER, 'admin_update_user', {
    'p_user_id': SESS[SUPER][1], 'p_full_name': 'מגמת הרבנות', 'p_personal_id': SUPER,
    'p_unit_symbol': 'המרכז לאימונים לוגיסטיים', 'p_military_rank': None, 'p_military_role': None,
    'p_phone': None, 'p_role': 'user'})
check('חסום מלערוך את מגמת הרבנות', denied(r), r)
plain = call(f'/rest/v1/users?select=id,full_name,personal_id,phone,military_role&personal_id=eq.{PLAIN}', key=SRV)[0]
r = rpc(COMMANDER, 'admin_update_user', {
    'p_user_id': plain['id'], 'p_full_name': plain['full_name'], 'p_personal_id': plain['personal_id'],
    'p_unit_symbol': 'תוכי 99', 'p_military_rank': None, 'p_military_role': plain['military_role'],
    'p_phone': plain['phone'], 'p_role': 'user'})
check('רשאי לערוך משתמש רגיל', not denied(r), r)
print()

# ---- 3) קצין ----
print('--- קצין (admin) ---')
n_users = rows(OFFICER, 'users')
check('רואה רק את עצמו ברשימת המשתמשים', n_users == 1, n_users)
r = call(f'/rest/v1/users?select=id&id=eq.{SESS[SUPER][1]}', key=ANON, token=SESS[OFFICER][0])
check('לא רואה את מגמת הרבנות', isinstance(r, list) and len(r) == 0, r)
r = call(f'/rest/v1/users?select=id&id=eq.{SESS[INSTR][1]}', key=ANON, token=SESS[OFFICER][0])
check('לא רואה חיילים בטבלת המשתמשים', isinstance(r, list) and len(r) == 0, r)
check('רואה את החיילים (staff)', rows(OFFICER, 'soldiers') == 7, rows(OFFICER, 'soldiers'))
r = rpc(OFFICER, 'admin_update_soldier', noop_soldier_payload(SESS[INSTR][1]))
check('רשאי לערוך חייל', not denied(r), r)
r = rpc(OFFICER, 'admin_update_soldier', noop_soldier_payload(SESS[OFFICER2][1]))
check('חסום מלערוך קצין אחר', denied(r), r)
r = rpc(OFFICER, 'admin_update_soldier', noop_soldier_payload(SESS[COMMANDER][1]))
check('חסום מלערוך את מפקד המגמה', denied(r), r)
r = rpc(OFFICER, 'admin_update_soldier', noop_soldier_payload(SESS[OFFICER][1]))
check('חסום מלערוך את עצמו', denied(r), r)
r = rpc(OFFICER, 'admin_update_user', {
    'p_user_id': plain['id'], 'p_full_name': plain['full_name'], 'p_personal_id': plain['personal_id'],
    'p_unit_symbol': 'תוכי 99', 'p_military_rank': None, 'p_military_role': None,
    'p_phone': plain['phone'], 'p_role': 'user'})
check('חסום מלערוך משתמשים', denied(r), r)
r = rpc(OFFICER, 'admin_create_user', {
    'p_personal_id': '9900999', 'p_full_name': 'בדיקת קצין', 'p_password': 'x' * 12,
    'p_rank': 'סרן', 'p_role': 'admin', 'p_make_soldier': True})
check('חסום מליצור קצין', denied(r) and 'הרשאה' in str(r), r)
print()

# ---- 4) חייל ----
print('--- חייל (instructor) ---')
n_sol_i = rows(INSTR, 'soldiers')
# מבנה העץ (מזהים, דרגות, שיוך למפקד) פתוח לכל מחובר — זה מה שמאפשר
# לחייל לקבל התראת realtime. הפרטים האישיים נשארים ב-users ומוגנים.
check('רואה את מבנה העץ (נדרש לעדכון חי)', n_sol_i == 7, n_sol_i)
n_users_i = rows(INSTR, 'users')
check('רואה רק את שורת המשתמש של עצמו', n_users_i == 1, n_users_i)
check('לא רואה את מגמת הרבנות',
      len(call(f'/rest/v1/users?select=id&id=eq.{SESS[SUPER][1]}', key=ANON, token=SESS[INSTR][0]) or []) == 0)
r = rpc(INSTR, 'admin_update_soldier', noop_soldier_payload(SESS[INSTR][1]))
check('חסום מלערוך חייל', denied(r), r)
r = rpc(INSTR, 'admin_delete_user', {'p_user_id': SESS[INSTR][1]})
check('חסום מלמחוק חשבונות', denied(r), r)
print()

# ---- 5) מסלול הכתיבה עוד עובד אחרי שלילת הכתיבה הישירה ----
print('--- מפקד המגמה יוצר ומוחק חייל דרך הפונקציות ---')
import secrets as _s
pw = _s.token_urlsafe(12)
newu = rpc(COMMANDER, 'admin_create_user', {
    'p_personal_id': '9900700', 'p_full_name': 'בדיקת הרשאות', 'p_password': pw,
    'p_rank': "רב''ט", 'p_role': 'instructor', 'p_commander_id': byuid[SESS[OFFICER][1]]['id'],
    'p_unit_symbol': 'המרכז לאימונים לוגיסטיים', 'p_military_role': 'חונך', 'p_make_soldier': True})
check('יצירת חייל הצליחה', not denied(newu), newu)
if not denied(newu):
    check('החייל נוצר בטבלה', rows(COMMANDER, 'soldiers') == 8, rows(COMMANDER, 'soldiers'))
    d = rpc(COMMANDER, 'admin_delete_user', {'p_user_id': newu})
    check('מחיקת החייל הצליחה', not denied(d), d)
    check('חזרנו ל-7 חיילים', rows(COMMANDER, 'soldiers') == 7, rows(COMMANDER, 'soldiers'))

# ---- 6) קצין לא יכול לכתוב ישירות ל-REST (עוקף את הפונקציה) ----
print('--- כתיבה ישירה ל-REST נחסמה ---')
direct = call(f"/rest/v1/soldiers?id=eq.{byuid[SESS[INSTR][1]]['id']}",
              {'rank': 'רב סרן'}, key=ANON, token=SESS[OFFICER][0], method='PATCH')
check('קצין לא כותב ישירות לטבלת החיילים', denied(direct), direct)
direct2 = call(f"/rest/v1/users?id=eq.{SESS[OFFICER][1]}",
               {'role': 'super_admin'}, key=ANON, token=SESS[OFFICER][0], method='PATCH')
check('קצין לא מסלים את עצמו ל-super_admin', denied(direct2), direct2)

# ---- 7) נתונים לא נפגעו ----
print('--- שלמות הנתונים ---')
after = call('/rest/v1/users?select=personal_id,role&order=created_at.asc', key=SRV)
check('קודי התפקידים לא השתנו בבדיקות',
      {u['personal_id']: u['role'] for u in after} == got,
      {u['personal_id']: u['role'] for u in after})
check('סה"כ חיילים נשאר 7', len(call('/rest/v1/soldiers?select=id', key=SRV)) == 7)

print('\n===== תוצאה:', 'הכל עבר ✓' if ok else 'יש כשלים ✗', '=====')
sys.exit(0 if ok else 1)
