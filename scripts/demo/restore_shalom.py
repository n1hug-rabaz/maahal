import json, random, urllib.request, urllib.error, sys
sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import BASE, SERVICE

random.seed(96)
H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE,
     'Content-Type': 'application/json', 'Prefer': 'return=minimal'}
HJ = {**H, 'Prefer': 'return=representation'}
UNIT = 'המרכז לאימונים לוגיסטיים'


def call(m, p, b=None, rep=False):
    r = urllib.request.Request(BASE + p, data=json.dumps(b).encode() if b is not None else None,
                               headers=HJ if rep else H, method=m)
    try:
        raw = urllib.request.urlopen(r, timeout=60).read().decode()
        return json.loads(raw) if raw.strip() else True
    except urllib.error.HTTPError as e:
        print('  !', e.code, e.read().decode()[:120])
        return None


def get(p):
    return json.loads(urllib.request.urlopen(urllib.request.Request(BASE + '/rest/v1/' + p, headers=H), timeout=60).read())


# 1. משתמש auth
exists = [u for u in json.loads(urllib.request.urlopen(
    urllib.request.Request(BASE + '/auth/v1/admin/users?per_page=200', headers=H), timeout=60).read())['users']
    if u.get('email') == '9545328@maal.com']
if exists:
    uid = exists[0]['id']
    print('auth קיים:', uid[:8])
else:
    au = call('POST', '/auth/v1/admin/users', {
        'email': '9545328@maal.com', 'password': '12345678', 'email_confirm': True,
        'user_metadata': {'full_name': 'שלום כהן'}}, rep=True)
    uid = au['id']
    print('auth נוצר:', uid[:8])

# 2. פרופיל
if not get('users?id=eq.' + uid + '&select=id'):
    call('POST', '/rest/v1/users', {
        'id': uid, 'email': '9545328@maal.com', 'full_name': 'שלום כהן',
        'role': 'instructor', 'personal_id': '9545328', 'phone': '0587777557',
        'military_rank': 'רב״ט', 'military_role': "חונך יס''ר וזו״ק",
        'unit_symbol': UNIT, 'must_change_password': False})

# 3. רשומת חייל תחת מפקד המגמה
commander = get('users?role=eq.division_admin&select=id')[0]['id']
cmd_row = get('soldiers?user_id=eq.' + commander + '&select=id')
if not get('soldiers?user_id=eq.' + uid + '&select=id'):
    call('POST', '/rest/v1/soldiers', {'user_id': uid, 'rank': 'רב״ט',
                                       'commander_id': cmd_row[0]['id'] if cmd_row else None})

# 4. שיבוץ לאימונים מאושרים
mine = {a['request_id'] for a in get('training_assignments?select=request_id,user_id&user_id=eq.' + uid)}
reqs = [r['id'] for r in get('training_requests?status=eq.approved&select=id') if r['id'] not in mine][:12]
for i, rid in enumerate(reqs):
    call('POST', '/rest/v1/training_assignments?on_conflict=request_id,user_id',
         {'request_id': rid, 'user_id': uid, 'assignment_role': 'instructor',
          'is_lead_instructor': i % 3 == 0})

print('שיבוצים:', len(get('training_assignments?select=id&user_id=eq.' + uid)))
print('חיילים:', len(get('soldiers?select=id')))
