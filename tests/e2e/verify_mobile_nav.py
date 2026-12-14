"""בדיקת רגרסיה: הסרגל התחתון וכל דף — בכל תפקיד, במובייל.

מה שהתגלה: דפים שלא הופיעו ב-matcher של ה-middleware (/users, /my-trainings,
/notifications) עלו בלי רענון session, בלי אכיפת הרשאות ובלי פרטי המשתמש —
וזה מה שגרם לדף ריק ולסרגל שנעלם. הבדיקה הזו תופסת את זה אם יחזור.

הרצה: /usr/bin/python3 tests/e2e/verify_mobile_nav.py
"""

import base64
import json
import sys
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = 'http://127.0.0.1:3111'
ROOT = Path(__file__).resolve().parents[2]

# תפקיד → דפים שחייבים לעבוד, ודפים שחייבים להיות חסומים
CASES = [
    ('2789584', 'מגמת הרבנות',
     ['/dashboard', '/my-trainings', '/soldiers', '/users', '/notifications'], []),
    ('1977107', 'מפקד המגמה',
     ['/dashboard', '/my-trainings', '/soldiers', '/users', '/notifications'], []),
    ('3281755', 'קצין',
     ['/dashboard', '/my-trainings', '/soldiers', '/notifications'], ['/users']),
    ('9545328', 'חונך',
     ['/dashboard', '/my-trainings', '/soldiers'], ['/users']),
    ('1306562', 'משתמש',
     ['/dashboard', '/my-trainings'], ['/users', '/soldiers']),
]

passed, failed = 0, 0


def check(ok: bool, what: str):
    global passed, failed
    if ok:
        passed += 1
        print(f'  ✓ {what}')
    else:
        failed += 1
        print(f'  ✗ {what}')


def env() -> dict:
    out = {}
    for line in (ROOT / '.env.local').read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if '=' in line and not line.startswith('#'):
            k, v = line.split('=', 1)
            out[k] = v.strip().strip('"')
    return out


def main() -> int:
    e = env()
    url = e['NEXT_PUBLIC_SUPABASE_URL'].rstrip('/')
    anon, srv = e['NEXT_PUBLIC_SUPABASE_ANON_KEY'], e['SUPABASE_SERVICE_ROLE_KEY']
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

    with sync_playwright() as pw:
        for personal_id, label, allowed, blocked in CASES:
            link = call('/auth/v1/admin/generate_link',
                        {'type': 'magiclink', 'email': f'{personal_id}@maal.com'})
            sess = call('/auth/v1/verify',
                        {'type': 'magiclink', 'token_hash': link['hashed_token']})
            keep = ('access_token', 'token_type', 'expires_in', 'expires_at', 'refresh_token')
            session = {k: sess[k] for k in keep}
            session['user'] = sess['user']
            cookie = 'base64-' + base64.urlsafe_b64encode(
                json.dumps(session).encode()).decode()

            print(f'=== {label} ===')
            browser = pw.chromium.launch()
            ctx = browser.new_context(viewport={'width': 390, 'height': 844},
                                      is_mobile=True, has_touch=True, locale='he-IL')
            ctx.add_cookies([{'name': cookie_name, 'value': cookie, 'url': BASE}])
            page = ctx.new_page()
            errors: list[str] = []
            page.on('pageerror', lambda err: errors.append(str(err)[:120]))

            for route in allowed:
                errors.clear()
                page.goto(BASE + route, wait_until='commit')
                page.wait_for_timeout(2800)
                body = page.locator('body').inner_text().strip()
                nav = page.locator('nav a, nav button').count()
                check(page.url.endswith(route), f'{route} נטען ולא הופנה')
                check(len(body) > 20, f'{route} אינו דף ריק')
                check(nav >= 4, f'{route} מציג את הסרגל ({nav} פריטים)')
                check(not errors, f'{route} בלי שגיאות בדף')

            for route in blocked:
                page.goto(BASE + route, wait_until='commit')
                page.wait_for_timeout(1500)
                check(not page.url.endswith(route),
                      f'{route} חסום ל{label} (הופנה ל-{page.url.replace(BASE, "")})')

            browser.close()

    print()
    if failed:
        print(f'===== {failed} נכשלו, {passed} עברו =====')
        return 1
    print(f'===== הכל עבר ✓ ({passed} בדיקות) =====')
    return 0


if __name__ == '__main__':
    sys.exit(main())
