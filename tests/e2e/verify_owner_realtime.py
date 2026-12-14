"""משחזר את מה שדווח: משתמש רגיל, עדכון בזמן אמת, והתראות אצלו.

הבדיקה פותחת את מסך הבית של המשתמש שהזמין את האימון, דוחה את האימון
מהצד של הצוות, ובודקת שהכרטיס והפעמון של המזמין מתעדכנים לבד.
"""
import base64
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import date, timedelta
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
BASE = os.environ.get('MAAL_BASE', 'http://127.0.0.1:3111')
SHOTS = ROOT / 'tests' / 'e2e' / 'screenshots'
env = {}
for line in open(ROOT / '.env.local'):
    line = line.strip()
    if '=' in line and not line.startswith('#'):
        k, v = line.split('=', 1)
        env[k] = v.strip().strip('"')

URL = env['NEXT_PUBLIC_SUPABASE_URL'].rstrip('/')
ANON = env['NEXT_PUBLIC_SUPABASE_ANON_KEY']
SRV = env['SUPABASE_SERVICE_ROLE_KEY']
COOKIE = f"sb-{URL.split('//')[1].split('.')[0]}-auth-token"

OWNER = '1306562'      # המשתמש הרגיל שהזמין
COMMANDER = '1977107'  # מפקד המגמה שדוחה

D1 = (date.today() + timedelta(days=45)).isoformat()
D_SHOW = f'{D1[8:10]}/{D1[5:7]}/{D1[0:4]}'
created = []
ok = True


def call(path, payload=None, key=None, token=None, method=None, prefer=None):
    m = method or ('POST' if payload is not None else 'GET')
    h = {'apikey': ANON, 'Content-Type': 'application/json'}
    h['Authorization'] = 'Bearer ' + (token or key or SRV)
    if prefer:
        h['Prefer'] = prefer
    r = urllib.request.Request(URL + path, data=json.dumps(payload).encode() if payload is not None else None,
                              headers=h, method=m)
    try:
        b = urllib.request.urlopen(r, timeout=30).read().decode()
        return json.loads(b) if b.strip() else None
    except urllib.error.HTTPError as e:
        return {'__err__': e.read().decode()[:200]}


def check(label, cond, detail=''):
    global ok
    print(('  ✓ ' if cond else '  ✗ FAIL ') + label + ('' if cond else '  -> ' + str(detail)))
    if not cond:
        ok = False


def login(pid):
    link = call('/auth/v1/admin/generate_link', {'type': 'magiclink', 'email': f'{pid}@maal.com'})
    s = call('/auth/v1/verify', {'type': 'magiclink', 'token_hash': link['hashed_token']})
    sess = {k: s[k] for k in ('access_token', 'token_type', 'expires_in', 'expires_at', 'refresh_token')}
    sess['user'] = s['user']
    return ('base64-' + base64.urlsafe_b64encode(json.dumps(sess).encode()).decode(),
            s['access_token'], s['user']['id'])


try:
    owner_cookie, owner_tok, owner_uid = login(OWNER)
    _, staff_tok, staff_uid = login(COMMANDER)

    row = call('/rest/v1/training_requests', {
        'user_id': owner_uid, 'status': 'pending',
        'request_data': {
            'trainingIds': [2], 'times': [{'date': D1, 'startTime': '08:00', 'endTime': '10:00'}],
            'locationType': 'mal', 'zone': 'south', 'unitCode': 'תוכי 99',
            'contactPerson': {'name': 'דוד כהן', 'phone': '050-0000000'},
            'forceSize': {'commandersCustom': 1, 'soldiersCustom': 5},
        },
    }, prefer='return=representation')
    rid = row[0]['id']
    created.append(rid)

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(viewport={'width': 1440, 'height': 1000}, locale='he-IL')
        ctx.add_cookies([{'name': COOKIE, 'value': owner_cookie, 'url': BASE}])
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)[:1200]))
        page.on('console', lambda m: errors.append('CONSOLE ' + m.text[:1200]) if m.type == 'error' else None)

        page.goto(BASE + '/my-requests')
        page.wait_for_selector(f'text={D_SHOW}', timeout=25000)
        check('המשתמש רואה את הבקשה שלו ברשימת הבקשות', True)
        check('פעמון ההתראות קיים אצל המשתמש הרגיל',
              page.locator('button[aria-label="התראות"]').count() == 1)

        # ===== דחייה מקצה הצוות, בזמן שהמסך של המשתמש פתוח =====
        res = call('/rest/v1/rpc/reject_training',
                   {'p_request_id': rid, 'p_reason': 'אין קצין פנוי בתאריך הזה'}, token=staff_tok)
        check('הדחייה בוצעה בשרת', res is None, res)

        try:
            page.locator(f':is(div, a).bg-white.rounded-xl', has_text=D_SHOW).first.get_by_text('נדחתה', exact=True).wait_for(timeout=20000)
            check('הכרטיס של המשתמש מתעדכן לנדחה בזמן אמת', True)
        except Exception:
            check('הכרטיס של המשתמש מתעדכן לנדחה בזמן אמת', False,
                  page.locator(':is(div, a).bg-white.rounded-xl', has_text=D_SHOW).first.inner_text()[:160])

        try:
            page.locator('button[aria-label="התראות"] span').first.wait_for(timeout=20000)
            badge = page.locator('button[aria-label="התראות"] span').first.inner_text()
            check('המונה על הפעמון מתעדכן אצל המשתמש', badge.strip().isdigit() and int(badge) >= 1, badge)
        except Exception:
            check('המונה על הפעמון מתעדכן אצל המשתמש', False, 'לא הופיע מונה')

        page.screenshot(path=str(SHOTS / 'owner_after_reject.png'), full_page=True)

        notes = call(f'/rest/v1/notifications?select=type,title,body&user_id=eq.{owner_uid}&order=created_at.desc', key=SRV) or []
        check('נוצרה התראה למשתמש על הדחייה',
              any(n['type'] == 'training_rejected' for n in notes), notes[:2])
        check('ההתראה כוללת את סיבת הדחייה',
              any('אין קצין פנוי' in (n['body'] or '') for n in notes), notes[:2])

        page.locator('button[aria-label="התראות"]').click()
        page.wait_for_timeout(1500)
        check('ההתראה מוצגת בפעמון של המשתמש',
              page.get_by_text('האימון שלך נדחה').count() > 0)
        page.screenshot(path=str(SHOTS / 'owner_bell.png'))

        check('אין שגיאות hydration בדף', not errors, errors[:1])
        browser.close()

finally:
    print('\n--- ניקוי ---')
    for r in created:
        call(f'/rest/v1/training_requests?id=eq.{r}', method='DELETE')
    left = [r for r in created if call(f'/rest/v1/training_requests?select=id&id=eq.{r}')]
    check('בקשות הבדיקה נמחקו', not left, left)

print()
print('===== תוצאה: ' + ('הכל עבר ✓' if ok else 'יש כשלים ✗') + ' =====')
sys.exit(0 if ok else 1)
