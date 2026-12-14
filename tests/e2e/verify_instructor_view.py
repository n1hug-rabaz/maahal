"""אימות נקודת המבט של חייל מגמה במסך חיילי המגמה — רואה, לא נוגע.

וגם אימות של שכבת ההרשאות בצד הלקוח (ניווט + גישה לנתיב).
"""
import json, urllib.request, urllib.error, secrets, sys, subprocess, shutil, os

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
INSTR = '9545328'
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


# ---------- א) שכבת ההרשאות בצד הלקוח ----------
print('--- א) ניווט וגישה לנתיב (lib/permissions) ---')
tmp = '/home/david/.hermes/cache/scratch/permcheck'
os.makedirs(tmp, exist_ok=True)
for f in ('roles.ts', 'permissions.ts'):
    shutil.copy(f'/home/david/maal/lib/{f}', tmp)
sed = open(f'{tmp}/permissions.ts').read().replace("from './roles'", "from './roles.ts'")
open(f'{tmp}/permissions.ts', 'w').write(sed)

js = """
const m = await import('/home/david/.hermes/cache/scratch/permcheck/permissions.ts');
const out = {};
for (const r of ['super_admin','division_admin','admin','instructor','user']) {
  out[r] = { nav: m.navItemsFor(r).map(i => i.key), soldiers: m.canAccess('/soldiers', r), reports: m.canAccess('/reports', r) };
}
console.log(JSON.stringify(out));
"""
res = subprocess.run(['node', '--experimental-strip-types', '--input-type=module', '-e', js],
                     capture_output=True, text=True)
try:
    nav = json.loads([l for l in res.stdout.splitlines() if l.strip().startswith('{')][-1])
except Exception:
    print('  output:', res.stdout[-400:], res.stderr[-400:])
    nav = {}

expect = {
    'super_admin':    {'soldiers': True,  'reports': True},
    'division_admin': {'soldiers': True,  'reports': True},
    'admin':          {'soldiers': True,  'reports': False},
    'instructor':     {'soldiers': True,  'reports': False},
    'user':           {'soldiers': False, 'reports': False},
}
for role, exp in expect.items():
    got = nav.get(role)
    if not got:
        check(f'{role} — הבדיקה רצה', False, 'no output')
        continue
    check(f'{role}: /soldiers={exp["soldiers"]} /reports={exp["reports"]}',
          got['soldiers'] == exp['soldiers'] and got['reports'] == exp['reports'], got)
    has_nav = 'soldiers' in got['nav']
    check(f'{role}: הפריט "חיילים" בניווט = {exp["soldiers"]}', has_nav == exp['soldiers'], got['nav'])
    check(f'{role}: הפריט "דוחות" בניווט = {exp["reports"]}',
          ('reports' in got['nav']) == exp['reports'], got['nav'])

# ---------- ב) מה החייל מקבל מהשרת ----------
print('\n--- ב) מה חייל מגמה רואה ועושה ---')
TOK, UID = session(INSTR)
roster = call('/rest/v1/rpc/soldiers_roster', {}, token=TOK)
check('רואה את כל 7 החיילים', isinstance(roster, list) and len(roster) == 7,
      len(roster) if isinstance(roster, list) else roster)
if isinstance(roster, list):
    check('לכולם יש שם מלא', all(r['full_name'] and r['full_name'] != '—' for r in roster))
    roles = {}
    for r in roster:
        roles[r['role']] = roles.get(r['role'], 0) + 1
    check('רואה מפקד מגמה, 2 קצינים ו-4 חונכים',
          roles.get('division_admin') == 1 and roles.get('admin') == 2 and roles.get('instructor') == 4, roles)
    for r in roster:
        allowed = call('/rest/v1/rpc/can_manage_soldier', {'p_soldier_id': r['soldier_id']}, token=TOK)
        if allowed is not False:
            check(f'אסור לו לנהל את {r["full_name"]}', False, allowed)
    check('אסור לו לנהל אף אחד מהסגל (כולל עצמו)',
          all(call('/rest/v1/rpc/can_manage_soldier', {'p_soldier_id': r['soldier_id']}, token=TOK) is False
              for r in roster))

check('אסור לו להעניק תפקיד instructor',
      call('/rest/v1/rpc/can_assign_role', {'p_role': 'instructor'}, token=TOK) is False)
check('אסור לו להעניק תפקיד admin',
      call('/rest/v1/rpc/can_assign_role', {'p_role': 'admin'}, token=TOK) is False)

pw = secrets.token_urlsafe(12)
new = call('/rest/v1/rpc/admin_create_user', {
    'p_personal_id': TEST_ID, 'p_full_name': 'בדיקת חייל', 'p_password': pw,
    'p_rank': "רב''ט", 'p_role': 'instructor', 'p_unit_symbol': 'המרכז לאימונים לוגיסטיים',
    'p_make_soldier': True}, key=ANON, token=TOK)
check('חסום מלהוסיף חייל', isinstance(new, dict) and '__err__' in new, new)

d = call('/rest/v1/rpc/admin_delete_user', {'p_user_id': UID}, key=ANON, token=TOK)
check('חסום מלמחוק (גם את עצמו)', isinstance(d, dict) and '__err__' in d, d)

print('\n--- ג) מוני האימונים לא חושפים משתמשים מחוץ למגמה ---')
counts = call('/rest/v1/rpc/admin_soldier_training_counts', {}, token=TOK)
print('  מונים שהחייל מקבל:', counts)
if isinstance(counts, list):
    pids = {c['personal_id'] for c in counts}
    check('רק מספרים אישיים של חיילי המגמה', pids.issubset({'1977107','3281755','8625378','9545328','4797502','2217057','2980100'}), pids)

print('\n--- ד) ניקוי ---')
left = call(f'/rest/v1/users?select=personal_id&personal_id=eq.{TEST_ID}', key=SRV)
print('  שאריות:', left)
if left:
    ok = False

print('\n===== תוצאה:', 'הכל עבר ✓' if ok else 'יש כשלים ✗', '=====')
sys.exit(0 if ok else 1)
