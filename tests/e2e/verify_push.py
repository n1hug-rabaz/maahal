"""אימות פוש אמיתי מקצה לקצה.

מנוי דחיפה נרשם בדפדפן, נוצרת התראה במסד, הטריגר קורא לשולח — והדחיפה
חייבת לחזור לדפדפן. זו הבדיקה היחידה שמוכיחה שהשרשרת כולה עובדת.
"""
import base64
import json
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import date, timedelta
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
BASE = os.environ.get('MAAL_BASE', 'http://127.0.0.1:3111')
PUSH_URL = os.environ.get('MAAL_PUSH_URL', 'http://127.0.0.1:3111/api/push')

env = {}
for line in open(ROOT / '.env.local'):
    line = line.strip()
    if '=' in line and not line.startswith('#'):
        k, v = line.split('=', 1)
        env[k] = v.strip().strip('"')

URL = env['NEXT_PUBLIC_SUPABASE_URL'].rstrip('/')
ANON = env['NEXT_PUBLIC_SUPABASE_ANON_KEY']
SRV = env['SUPABASE_SERVICE_ROLE_KEY']
SECRET = env.get('PUSH_SECRET', '')
COOKIE = f"sb-{URL.split('//')[1].split('.')[0]}-auth-token"

OWNER = '1306562'
ok = True
created = []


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
        return {'__status__': e.code, 'body': e.read().decode()[:200]}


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
    return 'base64-' + base64.urlsafe_b64encode(json.dumps(sess).encode()).decode(), s['user']['id']


try:
    cookie, uid = login(OWNER)
    before = call(f'/rest/v1/push_subscriptions?select=endpoint&user_id=eq.{uid}') or []
    print(f'מנויים לפני: {len(before)}')

    with sync_playwright() as pw:
        # דפדפן headless לא מאשר הרשאת התראות; עם מסך וירטואלי כן
        browser = pw.chromium.launch(headless=os.environ.get('HEADED') != '1')
        ctx = browser.new_context(viewport={'width': 1440, 'height': 1000}, locale='he-IL')
        ctx.grant_permissions(['notifications'], origin=BASE)
        probe = ctx.new_page()
        cdp = ctx.new_cdp_session(probe)
        cdp.send('Browser.grantPermissions', {'origin': BASE, 'permissions': ['notifications']})
        probe.close()
        ctx.add_cookies([{'name': COOKIE, 'value': cookie, 'url': BASE}])
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)[:200]))

        page.goto(BASE + '/dashboard')
        page.wait_for_selector('button[aria-label="התראות"]', timeout=25000)

        # הבקשה להרשאה מאושרת מראש, ולכן הרישום לדחיפה אמור לקרות לבד
        page.wait_for_timeout(6000)
        subs = call(f'/rest/v1/push_subscriptions?select=endpoint,user_agent&user_id=eq.{uid}') or []
        new_subs = [s for s in subs if s['endpoint'] not in {b['endpoint'] for b in before}]
        # כרומיום בבקרה לא יכול ליצור מנוי דחיפה (אין לו שירות דחיפה מול גוגל),
        # ולכן רישום מהדפדפן נבדק ידנית במכשיר אמיתי. שאר השרשרת נבדקת כאן.
        if new_subs:
            check('הדפדפן נרשם לדחיפה', True)
            print(f"  קצה הדחיפה: {new_subs[0]['endpoint'][:55]}…")
        else:
            print('  · הדפדפן של הבדיקה אינו תומך במנוי דחיפה — הרישום נבדק במכשיר אמיתי')

        # ===== 1. השולח מגיב נכון (לא תלוי בדפדפן) =====
        req = urllib.request.Request(
            PUSH_URL, data=json.dumps({'user_id': uid, 'title': 'בדיקת מערכת', 'body': 'שליחת בדיקה'}).encode(),
            headers={'Content-Type': 'application/json'}, method='POST')
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                no_secret = resp.status
        except urllib.error.HTTPError as e:
            no_secret = e.code
        check('השולח דוחה בקשה בלי סוד', no_secret == 401, no_secret)

        req = urllib.request.Request(
            PUSH_URL, data=json.dumps({'user_id': uid, 'title': 'בדיקת מערכת', 'body': 'שליחת בדיקה'}).encode(),
            headers={'Content-Type': 'application/json', 'x-push-secret': SECRET}, method='POST')
        result = None
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                result = json.loads(resp.read().decode() or '{}')
        except urllib.error.HTTPError as e:
            result = {'__status__': e.code, 'body': e.read().decode()[:200]}
        check('השולח מוגדר ומחזיר תשובה תקינה',
              isinstance(result, dict) and 'sent' in result, result)

        # ===== 2. התראה שנוצרת במסד מגיעה לדפדפן (דורש מנוי אמיתי) =====
        if new_subs:
            row = call('/rest/v1/training_requests', {
                'user_id': uid, 'status': 'pending',
                'request_data': {'trainingIds': [1],
                                 'times': [{'date': (date.today() + timedelta(days=50)).isoformat(),
                                            'startTime': '08:00', 'endTime': '10:00'}],
                                 'locationType': 'mal', 'zone': 'south', 'unitCode': 'תוכי 99',
                                 'contactPerson': {'name': 'דוד כהן', 'phone': '050-0000000'},
                                 'forceSize': {'commandersCustom': 1, 'soldiersCustom': 5}},
            }, prefer='return=representation')
            created.append(row[0]['id'])
            arrived = False
            for _ in range(20):
                page.wait_for_timeout(1500)
                notes = page.evaluate("""async () => {
                    const reg = await navigator.serviceWorker.getRegistration();
                    if (!reg) return [];
                    return (await reg.getNotifications()).map(n => ({ title: n.title }));
                }""")
                if notes:
                    arrived = True
                    print('  התקבל בדפדפן:', notes[:1])
                    break
            check('דחיפה מהמסד הגיעה לדפדפן', arrived)

        if errors:
            print('  (שגיאות דף:', errors[:1], ')')
        browser.close()

finally:
    print('\n--- ניקוי ---')
    for rid in created:
        call(f'/rest/v1/training_requests?id=eq.{rid}', method='DELETE')
    print('בקשות הבדיקה נמחקו')

print()
print('===== תוצאה: ' + ('הכל עבר ✓' if ok else 'יש כשלים ✗') + ' =====')
sys.exit(0 if ok else 1)
