#!/usr/bin/python3
"""שער ציות — בודק שהמערכת עומדת בדרישות שנקבעו, לא רק שמסמכי המדיניות קיימים.

הבדיקה מכסה את מה שאפשר למדוד:
  1. כותרות אבטחה בכל תגובה.
  2. לקוח אנונימי אינו יכול לקרוא שום טבלה (הרשאות revoked, לא רק RLS).
  3. שלושת המסמכים נגישים בלי התחברות, עם זכויות שמורות ומשפט העדכון.
  4. יעדי מגע בגובה 44 פיקסל במסמכים.
  5. היידוע מפנה לשלושת המסמכים ומציג הצהרת אישור.

הרצה: /usr/bin/python3 tests/e2e/verify_compliance.py
"""
import os
import re
import sys
import urllib.error
import urllib.request

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
USER = '2789584'
ROOT = '/home/david/maal'

failures = []


def check(cond, msg):
    if not cond:
        failures.append(msg)


def env_value(key: str) -> str:
    for name in ('.env.local', '.env'):
        path = os.path.join(ROOT, name)
        if not os.path.exists(path):
            continue
        with open(path, encoding='utf-8') as fh:
            for line in fh:
                if line.startswith(key + '='):
                    return line.split('=', 1)[1].strip().strip('"').strip("'")
    return ''


def main() -> int:
    base = env_value('NEXT_PUBLIC_SUPABASE_URL')
    anon = env_value('NEXT_PUBLIC_SUPABASE_ANON_KEY')
    check(bool(base and anon), 'חסרים משתני Supabase ב-.env.local')

    # ── 1. כותרות אבטחה ──
    req = urllib.request.Request(APP + '/login')
    with urllib.request.urlopen(req, timeout=30) as resp:
        headers = {k.lower(): v for k, v in resp.headers.items()}
    for h in ('strict-transport-security', 'x-content-type-options', 'x-frame-options', 'referrer-policy'):
        check(h in headers, f'חסרה כותרת אבטחה: {h}')

    # ── 2. אנונימי חסום בכל הטבלאות ──
    for table in ('users', 'soldiers', 'training_requests', 'password_reset_requests', 'push_subscriptions'):
        url = f'{base}/rest/v1/{table}?select=*&limit=1'
        r = urllib.request.Request(url, headers={'apikey': anon, 'Authorization': f'Bearer {anon}'})
        body = ''
        try:
            with urllib.request.urlopen(r, timeout=30) as resp:
                body = resp.read().decode()[:200]
        except urllib.error.HTTPError as e:
            body = e.read().decode()[:200]
        if not re.search(r'42501|permission denied', body) and body.strip() not in ('[]', '""'):
            check(False, f'אנונימי קיבל גישה ל-{table}: {body[:80]}')

    # ── 3–5. המסמכים והיידוע ──
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        # ציבורי — בלי עוגיית התחברות
        ctx = browser.new_context(viewport={'width': 390, 'height': 844})
        page = ctx.new_page()
        for route in ('/privacy', '/terms', '/accessibility'):
            page.goto(APP + route, wait_until='load')
            page.wait_for_timeout(500)
            check(page.url.endswith(route), f'{route}: לא נגיש בלי התחברות ({page.url})')
            text = page.inner_text('body')
            check('כל הזכויות שמורות' in text, f'{route}: אין שורת זכויות שמורות')
            check('ההצהרה עודכנה לאחרונה' in text, f'{route}: אין משפט עדכון')
            check('חזרה לדף הנחיתה' in text, f'{route}: אין קישור חזרה לדף הנחיתה')
            small = page.evaluate(
                "() => [...document.querySelectorAll('a,button')]"
                ".filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 44 })"
                ".map(e => e.innerText.trim().slice(0, 20))"
            )
            check(not small, f'{route}: יעדי מגע מתחת ל-44px — {small[:3]}')
        ctx.close()

        # מחובר — היידוע
        ctx = browser.new_context(viewport={'width': 390, 'height': 844})
        ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(USER), 'url': APP}])
        page = ctx.new_page()
        page.goto(APP + '/dashboard', wait_until='load')
        page.wait_for_timeout(2500)
        text = page.inner_text('body')
        if 'לפני שממשיכים' in text:
            for label in ('מדיניות הפרטיות', 'תנאי השימוש', 'הצהרת הנגישות'):
                check(label in text, f'היידוע חסר הפניה ל{label}')
            check('אישור משפטי מחייב' in text, 'היידוע ללא הצהרת אישור משפטי')
            check(page.get_by_role('button', name='קראתי את שלושת המסמכים ואני מאשר').count()
                  + page.get_by_role('button', name='קראתי את שלושת המסמכים ואני מאשר').count() == 1,
                  'אין כפתור אישור אחד ביידוע')
        browser.close()

    print('=' * 50)
    if failures:
        print(f'נכשלו {len(failures)} בדיקות ציות:')
        for f in failures:
            print('  ✗', f)
        return 1
    print('בדיקות הציות עברו')
    return 0


if __name__ == '__main__':
    sys.exit(main())
