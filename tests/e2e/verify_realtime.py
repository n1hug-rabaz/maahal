"""אימות עדכון חי (realtime) באמת — מול שרת ה-realtime של Supabase.

הבדיקה: חייל מגמה מתחבר ל-realtime, ואז מפקד המגמה מוסיף חייל דרך
המערכת. החייל אמור לקבל התראה בלי לרענן.

זה בדיוק המקרה שהיה שבור: המדיניות הקודמת התירה לחייל לקרוא רק את
השורה של עצמו, ו-Realtime מעביר התראה רק על שורה שהמשתמש רשאי לקרוא.
"""
import asyncio, json, secrets, sys, urllib.request, urllib.error
import websockets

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
WS = URL.replace('https://', 'wss://') + '/realtime/v1/websocket?apikey=' + ANON + '&vsn=1.0.0'
INSTRUCTOR = '9545328'
CREATOR = '1977107'
TEST_ID = '9900777'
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
        return {'__err__': e.read().decode()[:200]}


def session(pid):
    l = call('/auth/v1/admin/generate_link', {'type': 'magiclink', 'email': f'{pid}@maal.com'}, key=SRV)
    s = call('/auth/v1/verify', {'type': 'magiclink', 'token_hash': l['hashed_token']}, key=SRV)
    return s['access_token'], s['user']['id']


def check(label, cond, detail=''):
    global ok
    print(('  ✓ ' if cond else '  ✗ FAIL ') + label + ('' if cond else '  -> ' + str(detail)))
    if not cond:
        ok = False


def cleanup():
    r = call(f'/rest/v1/users?select=id&personal_id=eq.{TEST_ID}', key=SRV)
    if isinstance(r, list):
        for u in r:
            tok, _ = session(CREATOR)
            call('/rest/v1/rpc/admin_delete_user', {'p_user_id': u['id']}, key=ANON, token=tok)


async def main():
    cleanup()
    print('--- מתחבר ל-realtime כחייל מגמה (1111114) ---')
    tok, uid = session(INSTRUCTOR)
    events = []

    async with websockets.connect(WS, max_size=2**20) as ws:
        await ws.send(json.dumps({
            'topic': 'realtime:maal-test', 'event': 'phx_join', 'ref': '1',
            'payload': {
                'config': {
                    'broadcast': {'self': False},
                    'presence': {'key': ''},
                    'postgres_changes': [
                        {'event': '*', 'schema': 'public', 'table': 'soldiers'},
                    ],
                },
                'access_token': tok,
            },
        }))

        # ממתין לאישור ההצטרפות
        joined = False
        for _ in range(20):
            raw = await asyncio.wait_for(ws.recv(), timeout=10)
            msg = json.loads(raw)
            if msg.get('event') == 'phx_reply' and msg.get('ref') == '1':
                joined = msg.get('payload', {}).get('status') == 'ok'
                break
            if msg.get('event') == 'system':
                print('    system:', json.dumps(msg.get('payload'))[:120])
        check('ההצטרפות לערוץ הצליחה', joined)

        print('\n--- מפקד המגמה מוסיף חייל דרך המערכת ---')
        adm_tok, _ = session(CREATOR)
        pw = secrets.token_urlsafe(12)
        # מפקד המגמה יוצר חייל תחת הקצין
        off_tok, off_uid = session('3281755')
        officer = call(f"/rest/v1/soldiers?select=id&user_id=in.({off_uid})", key=SRV)
        new = call('/rest/v1/rpc/admin_create_user', {
            'p_personal_id': TEST_ID, 'p_full_name': 'בדיקת realtime', 'p_password': pw,
            'p_rank': "רב''ט", 'p_role': 'instructor',
            'p_commander_id': officer[0]['id'] if officer else None,
            'p_unit_symbol': 'המרכז לאימונים לוגיסטיים', 'p_make_soldier': True
        }, key=ANON, token=adm_tok)
        check('החייל נוצר', isinstance(new, str), new)

        print('\n--- ממתין להתראת realtime אצל החייל ---')
        try:
            deadline = asyncio.get_event_loop().time() + 15
            while asyncio.get_event_loop().time() < deadline:
                raw = await asyncio.wait_for(ws.recv(), timeout=15)
                msg = json.loads(raw)
                if msg.get('event') == 'postgres_changes':
                    events.append(msg)
                    break
        except asyncio.TimeoutError:
            pass

        check('החייל קיבל התראה על הוספת חייל (בלי רענון)', len(events) > 0, 'לא התקבלה התראה')
        if events:
            data = events[0]['payload'].get('data', {})
            print('    סוג השינוי:', data.get('type'), '| טבלה:', data.get('table'))
            row = data.get('record') or {}
            check('ההתראה על הטבלה הנכונה', data.get('table') == 'soldiers', data.get('table'))
            check('ההתראה היא על ההוספה שלנו', row.get('user_id') == new, row.get('user_id'))

    print('\n--- ניקוי ---')
    cleanup()
    left = call(f'/rest/v1/users?select=personal_id&personal_id=eq.{TEST_ID}', key=SRV)
    print('  שאריות:', left)
    if left:
        ok = False


asyncio.run(main())
print('\n===== תוצאה:', 'הכל עבר ✓' if ok else 'יש כשלים ✗', '=====')
sys.exit(0 if ok else 1)
