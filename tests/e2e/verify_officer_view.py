"""אימות נקודת המבט של הקצין במסך חיילי המגמה.

בודק בדיוק את מה ששלום ביקש:
- רואה את כולם: מפקד המגמה, הקצינים והחונכים
- לא יכול לערוך או למחוק את מפקד המגמה (וגם לא קצינים אחרים)
- כן יכול להוסיף חייל — ובן דרגות חיילים בלבד
"""
import json, urllib.request, urllib.error, secrets, sys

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
OFFICER = '3281755'
TEST_ID = '9900888'
ok = True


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


def session(pid):
    l = call('/auth/v1/admin/generate_link', {'type': 'magiclink', 'email': f'{pid}@maal.com'}, key=SRV)
    if isinstance(l, dict) and '__err__' in l:
        print('FAIL', l); sys.exit(1)
    s = call('/auth/v1/verify', {'type': 'magiclink', 'token_hash': l['hashed_token']}, key=SRV)
    return s['access_token'], s['user']['id']


TOK, UID = session(OFFICER)
print('--- 1) הקצין טוען את מסך חיילי המגמה ---')
roster = call('/rest/v1/rpc/soldiers_roster', {}, token=TOK)
check('הקריאה הצליחה', isinstance(roster, list), roster)
if not isinstance(roster, list):
    sys.exit(1)

check('רואה את כל 7 החיילים', len(roster) == 7, len(roster))
missing = [r for r in roster if not r['full_name'] or r['full_name'] == '—']
check('לכל שורה יש שם מלא', not missing, missing)
missing_pid = [r for r in roster if not r['personal_id']]
check('לכל שורה יש מספר אישי', not missing_pid, len(missing_pid))

roles = {}
for r in roster:
    roles.setdefault(r['role'], []).append(r['full_name'])
print('    לפי תפקיד:', {k: len(v) for k, v in roles.items()})
check('רואה את מפקד המגמה', len(roles.get('division_admin', [])) == 1, roles.get('division_admin'))
check('רואה את שני הקצינים', len(roles.get('admin', [])) == 2, roles.get('admin'))
check('רואה את 4 החונכים', len(roles.get('instructor', [])) == 4, roles.get('instructor'))

print('\n--- 2) מה מותר לו לערוך ולמחוק ---')
commander = [r for r in roster if r['role'] == 'division_admin'][0]
officers = [r for r in roster if r['role'] == 'admin']
instructors = [r for r in roster if r['role'] == 'instructor']
me = [r for r in roster if r['user_id'] == UID]
check('מוצא את עצמו ברשימה', len(me) == 1, me)

check('אסור לו לנהל את מפקד המגמה',
      call('/rest/v1/rpc/can_manage_soldier', {'p_soldier_id': commander['soldier_id']}, token=TOK) is False)
for o in officers:
    allowed = call('/rest/v1/rpc/can_manage_soldier', {'p_soldier_id': o['soldier_id']}, token=TOK)
    check(f"אסור לו לנהל את הקצין {o['full_name']}", allowed is False, allowed)
for i in instructors:
    allowed = call('/rest/v1/rpc/can_manage_soldier', {'p_soldier_id': i['soldier_id']}, token=TOK)
    check(f"מותר לו לנהל את החונך {i['full_name']}", allowed is True, allowed)

print('\n--- 3) הוספת חייל ---')
check('מותר לו להעניק תפקיד instructor',
      call('/rest/v1/rpc/can_assign_role', {'p_role': 'instructor'}, token=TOK) is True)
check('אסור לו להעניק תפקיד admin',
      call('/rest/v1/rpc/can_assign_role', {'p_role': 'admin'}, token=TOK) is False)
check('אסור לו להעניק תפקיד division_admin',
      call('/rest/v1/rpc/can_assign_role', {'p_role': 'division_admin'}, token=TOK) is False)

pw = secrets.token_urlsafe(12)
new = call('/rest/v1/rpc/admin_create_user', {
    'p_personal_id': TEST_ID, 'p_full_name': 'בדיקת קצין', 'p_password': pw,
    'p_rank': "רב''ט", 'p_role': 'instructor', 'p_commander_id': me[0]['soldier_id'],
    'p_unit_symbol': 'המרכז לאימונים לוגיסטיים', 'p_military_role': 'חונך',
    'p_make_soldier': True}, key=ANON, token=TOK)
check('הקצין הצליח להוסיף חייל', isinstance(new, str), new)

if isinstance(new, str):
    r2 = call('/rest/v1/rpc/soldiers_roster', {}, token=TOK)
    check('החייל החדש מופיע אצלו ברשימה', any(x['personal_id'] == TEST_ID for x in r2))
    sid = [x['soldier_id'] for x in r2 if x['personal_id'] == TEST_ID][0]
    check('והוא כן יכול לערוך אותו',
          call('/rest/v1/rpc/can_manage_soldier', {'p_soldier_id': sid}, token=TOK) is True)
    call('/rest/v1/rpc/admin_delete_user', {'p_user_id': new}, key=ANON, token=TOK)
    r3 = call('/rest/v1/rpc/soldiers_roster', {}, token=TOK)
    check('חזרנו ל-7 חיילים אחרי המחיקה', len(r3) == 7, len(r3))

# ניסיון להוסיף קצין — חייב להיחסם
bad = call('/rest/v1/rpc/admin_create_user', {
    'p_personal_id': '9900899', 'p_full_name': 'קצין מזויף', 'p_password': pw,
    'p_rank': 'סרן', 'p_role': 'admin', 'p_unit_symbol': 'המרכז לאימונים לוגיסטיים',
    'p_make_soldier': True}, key=ANON, token=TOK)
check('לא יכול להוסיף קצין', isinstance(bad, dict) and '__err__' in bad, bad)

print('\n--- 4) ניקוי ---')
call(f'/rest/v1/users?personal_id=eq.9900899', {}, key=SRV, method='DELETE') if False else None
leftover = call('/rest/v1/users?select=personal_id&personal_id=in.(%229900888%22,%229900899%22)', key=SRV)
print('  שאריות:', leftover)
if leftover:
    ok = False

print('\n===== תוצאה:', 'הכל עבר ✓' if ok else 'יש כשלים ✗', '=====')
sys.exit(0 if ok else 1)
