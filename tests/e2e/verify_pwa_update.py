"""בדיקת רגרסיה: עדכון גרסה לא מעיף את המשתמש.

מה שהתגלה: האפליקציה רעננה את עצמה אוטומטית ברגע שזיהתה גרסה חדשה, וזה העיף
משתמשים מהאפליקציה המותקנת בכל פריסה. היום העדכון מוצג כהודעה קטנה, ורק
כשהמשתמש ברקע הוא מתעדכן בשקט.

הרצה: /usr/bin/python3 tests/e2e/verify_pwa_update.py
"""

import base64
import json
import sys
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = 'http://127.0.0.1:3111'
ROOT = Path(__file__).resolve().parents[2]

passed, failed = 0, 0


def check(ok: bool, what: str):
    global passed, failed
    if ok:
        passed += 1
        print(f'  ✓ {what}')
    else:
        failed += 1
        print(f'  ✗ {what}')


def main() -> int:
    env = {}
    for line in (ROOT / '.env.local').read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if '=' in line and not line.startswith('#'):
            k, v = line.split('=', 1)
            env[k] = v.strip().strip('"')

    url = env['NEXT_PUBLIC_SUPABASE_URL'].rstrip('/')
    anon, srv = env['NEXT_PUBLIC_SUPABASE_ANON_KEY'], env['SUPABASE_SERVICE_ROLE_KEY']
    cookie_name = f"sb-{url.split('//')[1].split('.')[0]}-auth-token"

    def call(path: str, payload=None):
        req = urllib.request.Request(
            url + path,
            data=json.dumps(payload).encode() if payload else None,
            headers={'apikey': anon, 'Authorization': f'Bearer {srv}',
                     'Content-Type': 'application/json'},
            method='POST' if payload else 'GET',
        )
        raw = urllib.request.urlopen(req, timeout=30).read().decode()
        return json.loads(raw) if raw.strip() else None

    link = call('/auth/v1/admin/generate_link',
                {'type': 'magiclink', 'email': '1111111@maal.com'})
    sess = call('/auth/v1/verify', {'type': 'magiclink', 'token_hash': link['hashed_token']})
    keep = ('access_token', 'token_type', 'expires_in', 'expires_at', 'refresh_token')
    session = {k: sess[k] for k in keep}
    session['user'] = sess['user']
    cookie = 'base64-' + base64.urlsafe_b64encode(json.dumps(session).encode()).decode()

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(viewport={'width': 390, 'height': 844},
                                  is_mobile=True, has_touch=True, locale='he-IL')
        ctx.add_cookies([{'name': cookie_name, 'value': cookie, 'url': BASE}])
        page = ctx.new_page()

        # מדמה פריסה חדשה: השרת מדווח גרסה שונה מזו שטעונה בדפדפן
        page.route('**/api/version*', lambda r: r.fulfill(
            status=200, content_type='application/json', body='{"id":"newer-build-999"}'))

        page.goto(BASE + '/dashboard', wait_until='commit')
        page.wait_for_timeout(4500)
        body = page.locator('body').inner_text()

        check('גרסה חדשה' in body, 'הודעת העדכון מוצגת למשתמש')
        check(page.url.endswith('/dashboard'), 'המשתמש נשאר באותו מסך ולא נותק')
        check(len(body) > 200, 'התוכן עדיין מוצג')

        page.locator('button', has_text='אחר').first.click()
        page.wait_for_timeout(800)
        check('גרסה חדשה' not in page.locator('body').inner_text(),
              'אפשר להמשיך לעבוד בלי לעדכן')

        page.goto(BASE + '/dashboard', wait_until='commit')
        page.wait_for_timeout(3500)
        check(page.url.endswith('/dashboard'), 'אחרי רענון המשתמש נשאר מחובר')

        browser.close()

    print()
    if failed:
        print(f'===== {failed} נכשלו, {passed} עברו =====')
        return 1
    print(f'===== הכל עבר ✓ ({passed} בדיקות) =====')
    return 0


if __name__ == '__main__':
    sys.exit(main())
