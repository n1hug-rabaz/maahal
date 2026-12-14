"""אימות מלא של מסלול ההתחברות — בדיוק כמו שהדפדפן עושה אותו.

מדמה את הזרימה החדשה: משתמש נוצר, מתחבר עם מספר אישי + סיסמה,
קורא את הפרופיל של עצמו, ומסמן שהחליף סיסמה. ואז מוחק הכול.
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


def session_for(pid):
    l = call('/auth/v1/admin/generate_link', {'type': 'magiclink', 'email': f'{pid}@maal.com'}, key=SRV)
    if isinstance(l, dict) and '__err__' in l:
        print('FAIL link', l); sys.exit(1)
    s = call('/auth/v1/verify', {'type': 'magiclink', 'token_hash': l['hashed_token']}, key=SRV)
    return s['access_token']


ADMIN = session_for('2789584')
pw = secrets.token_urlsafe(12)


def cleanup():
    r = call(f'/rest/v1/users?select=id&personal_id=eq.{TEST_ID}', key=SRV)
    if isinstance(r, list):
        for u in r:
            call('/rest/v1/rpc/admin_delete_user', {'p_user_id': u['id']}, key=ANON, token=ADMIN)


print('--- ניקוי שאריות ---')
cleanup()

try:
    # ---------- 1) יצירת משתמש ----------
    print('\n--- 1) יצירת משתמש בדיקה ---')
    uid = call('/rest/v1/rpc/admin_create_user', {
        'p_personal_id': TEST_ID, 'p_full_name': 'בדיקת התחברות', 'p_password': pw,
        'p_role': 'user', 'p_unit_symbol': 'תוכי 18'}, key=ANON, token=ADMIN)
    if isinstance(uid, dict):
        print('FAIL', uid); sys.exit(1)
    check('המשתמש נוצר', isinstance(uid, str), uid)

    # ---------- 2) התחברות אמיתית כמו בדפדפן ----------
    print('\n--- 2) התחברות עם מספר אישי + סיסמה (הזרימה החדשה) ---')
    login = call('/auth/v1/token?grant_type=password', {
        'email': f'{TEST_ID}@maal.com', 'password': pw})
    check('ההתחברות הצליחה', isinstance(login, dict) and bool(login.get('access_token')), login)
    if not isinstance(login, dict) or 'access_token' not in login:
        raise SystemExit(1)
    TOK = login['access_token']

    # ---------- 3) קריאה שאחרי ההתחברות: הפרופיל של עצמי ----------
    print('\n--- 3) אחרי ההתחברות — קריאת הפרופיל של עצמי ---')
    prof = call(f'/rest/v1/users?select=role,must_change_password&id=eq.{login["user"]["id"]}',
                token=TOK)
    check('הפרופיל נקרא', isinstance(prof, list) and len(prof) == 1, prof)
    check('must_change_password=true (סיסמה ראשונית)',
          isinstance(prof, list) and prof and prof[0]['must_change_password'] is True, prof)

    # ---------- 4) סימון החלפת סיסמה דרך הפונקציה ----------
    print('\n--- 4) סימון "החלפתי סיסמה" ---')
    r = call('/rest/v1/rpc/complete_password_change', {}, token=TOK)
    check('הפונקציה עבדה', not (isinstance(r, dict) and '__err__' in r), r)
    after = call(f'/rest/v1/users?select=must_change_password&id=eq.{login["user"]["id"]}', key=SRV)[0]
    check('must_change_password=false נשמר', after['must_change_password'] is False, after)

    # ---------- 5) סיסמה שגויה ומספר לא קיים ----------
    print('\n--- 5) כשל התחברות מדווח נכון ---')
    bad = call('/auth/v1/token?grant_type=password', {'email': f'{TEST_ID}@maal.com', 'password': 'wrong-pass'})
    check('סיסמה שגויה נדחית', isinstance(bad, dict) and 'access_token' not in bad, bad)
    ghost = call('/auth/v1/token?grant_type=password', {'email': '0000000@maal.com', 'password': pw})
    check('מספר אישי לא קיים נדחה', isinstance(ghost, dict) and 'access_token' not in ghost, ghost)

    # ---------- 6) anon לא קורא את טבלת המשתמשים ----------
    print('\n--- 6) מפתח ה-anon חסום ----------')
    anon_u = call('/rest/v1/users?select=id', key=ANON)
    check('anon לא קורא משתמשים',
          (isinstance(anon_u, list) and len(anon_u) == 0) or (isinstance(anon_u, dict) and '__err__' in anon_u),
          anon_u)

finally:
    print('\n--- ניקוי ---')
    cleanup()
    rest = call(f'/rest/v1/users?select=personal_id&personal_id=eq.{TEST_ID}', key=SRV)
    print('  שאריות:', rest)
    if rest:
        ok = False

print('\n===== תוצאה:', 'הכל עבר ✓' if ok else 'יש כשלים ✗', '=====')
sys.exit(0 if ok else 1)
