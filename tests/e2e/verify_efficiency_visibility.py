"""אימות נראות מדדי היעילות — לפי מי שמסתכל.

בודק גם את שכבת ה-UI (canSeeEfficiency) וגם את שכבת ה-DB: המספר שממנו
נגזר המדד (מספר האימונים) לא מגיע למי שאסור לו לראות אותו.
"""
import json, urllib.request, urllib.error, sys, subprocess, shutil, os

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
PEOPLE = {'super_admin': '2789584', 'division_admin': '1977107',
          'admin': '3281755', 'instructor': '9545328'}
ok = True


def call(path, payload=None, key=None, token=None):
    m = 'POST' if payload is not None else 'GET'
    h = {'apikey': key or ANON, 'Content-Type': 'application/json'}
    h['Authorization'] = 'Bearer ' + (token or key or ANON)
    d = json.dumps(payload).encode() if payload is not None else None
    r = urllib.request.Request(URL + path, data=d, headers=h, method=m)
    try:
        b = urllib.request.urlopen(r, timeout=30).read().decode()
        return json.loads(b) if b.strip() else None
    except urllib.error.HTTPError as e:
        return {'__err__': e.read().decode()[:180]}


def check(label, cond, detail=''):
    global ok
    print(('  ✓ ' if cond else '  ✗ FAIL ') + label + ('' if cond else '  -> ' + str(detail)))
    if not cond:
        ok = False


def session(pid):
    l = call('/auth/v1/admin/generate_link', {'type': 'magiclink', 'email': f'{pid}@maal.com'}, key=SRV)
    s = call('/auth/v1/verify', {'type': 'magiclink', 'token_hash': l['hashed_token']}, key=SRV)
    return s['access_token']


# ---------- א) שכבת ה-UI ----------
print('--- א) canSeeEfficiency בכל שילוב ---')
tmp = '/home/david/.hermes/cache/scratch/permcheck'
os.makedirs(tmp, exist_ok=True)
for f in ('roles.ts', 'permissions.ts'):
    shutil.copy(f'/home/david/maal/lib/{f}', tmp)
# קוראים *לפני* שכותבים — אחרת ה-open('w') מרוקן את הקובץ לפני הקריאה
src = open(f'{tmp}/permissions.ts').read().replace("from './roles'", "from './roles.ts'")
open(f'{tmp}/permissions.ts', 'w').write(src)

js = """
const m = await import('/home/david/.hermes/cache/scratch/permcheck/permissions.ts');
const viewers = ['super_admin','division_admin','admin','instructor','user'];
const targets = ['division_admin','admin','instructor'];
const out = {};
for (const v of viewers) for (const t of targets) out[v+'|'+t] = m.canSeeEfficiency(v, t);
console.log(JSON.stringify(out));
"""
res = subprocess.run(['node', '--experimental-strip-types', '--input-type=module', '-e', js],
                     capture_output=True, text=True)
try:
    eff = json.loads([l for l in res.stdout.splitlines() if l.strip().startswith('{')][-1])
except Exception:
    print(res.stdout[-300:], res.stderr[-300:]); eff = {}

grid = {
    'super_admin':    {'division_admin': False, 'admin': True,  'instructor': True},
    'division_admin': {'division_admin': False, 'admin': True,  'instructor': True},
    'admin':          {'division_admin': False, 'admin': False, 'instructor': True},
    'instructor':     {'division_admin': False, 'admin': False, 'instructor': False},
    'user':           {'division_admin': False, 'admin': False, 'instructor': False},
}
for v, exp in grid.items():
    for t, want in exp.items():
        got = eff.get(f'{v}|{t}')
        check(f'{v} רואה יעילות של {t} = {want}', got is want, got)

# ---------- ב) שכבת ה-DB ----------
print('\n--- ב) מספר האימונים שמגיע לכל תפקיד ---')
allpids = {'1977107', '3281755', '8625378', '9545328', '4797502', '2217057', '2980100'}
for role, pid in PEOPLE.items():
    tok = session(pid)
    counts = call('/rest/v1/rpc/admin_soldier_training_counts', {}, token=tok)
    if not isinstance(counts, list):
        check(f'{role}: הקריאה הצליחה', False, counts); continue
    pids = {c['personal_id'] for c in counts}
    print(f'    {role:<15} -> {len(pids)} רשומות: {sorted(pids)}')
    if role in ('super_admin', 'division_admin'):
        # מפקד המגמה עצמו לא נכלל — אין לו מד
        check(f'{role} מקבל את כל החיילים חוץ ממפקד המגמה', pids == allpids - {'1977107'}, pids)
    elif role == 'admin':
        check('קצין מקבל רק חיילים (חונכים)',
              pids == {'9545328', '4797502', '2217057', '2980100'}, pids)
    else:
        check('חייל לא מקבל מספרי אימונים בכלל', pids == set(), pids)

# ---------- ג) הקצין עוד רואה את כל הסגל ----------
print('\n--- ג) הצפייה בסגל לא נפגעה ---')
for role, pid in PEOPLE.items():
    tok = session(pid)
    roster = call('/rest/v1/rpc/soldiers_roster', {}, token=tok)
    check(f'{role} רואה 7 חיילים', isinstance(roster, list) and len(roster) == 7,
          len(roster) if isinstance(roster, list) else roster)

print('\n===== תוצאה:', 'הכל עבר ✓' if ok else 'יש כשלים ✗', '=====')
sys.exit(0 if ok else 1)
