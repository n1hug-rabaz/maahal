#!/usr/bin/python3
"""בדיקת יידוע פרטיות — שהמדיניות קיימת, שהיא לא דולפת, ושהיידוע נרשם.

מה נבדק:
  1. /privacy ו-/terms נגישים בלי התחברות (הדין מחייב שהמסמך יהיה זמין).
  2. לאנונימי אין את מספר הטלפון בעמוד; למחובר יש.
  3. יידוע מופיע למשתמש שלא אישר, נעלם אחרי אישור, ולא חוזר ברענון.
  4. האישור נרשם במסד עם גרסה ותאריך.
  5. אין פנייה לשרת זר מהמסכים הציבוריים.

הרצה: /usr/bin/python3 tests/e2e/verify_privacy.py
"""
import sys

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for, session_for, api  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
USER = '2789584'
PHONE = '052-9028896'

PUBLIC = ['/', '/login', '/privacy', '/terms', '/accessibility']

failures = []


def check(cond, msg):
    if not cond:
        failures.append(msg)


def external_requests(page):
    names = page.evaluate("() => performance.getEntriesByType('resource').map(e => e.name)")
    return [n for n in names if 'supabase' not in n and not n.startswith(APP) and not n.startswith('data:')]


def main() -> int:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # ── אנונימי ──
        anon = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
        page = anon.new_page()

        for route in PUBLIC:
            resp = page.goto(APP + route, wait_until='load')
            page.wait_for_timeout(800)
            check(resp is not None and resp.status == 200, f'{route}: סטטוס {resp.status if resp else "?"}')
            ext = external_requests(page)
            check(not ext, f'{route}: פנייה לשרת זר — {ext[:2]}')

        page.goto(APP + '/privacy', wait_until='load')
        page.wait_for_timeout(600)
        body = page.inner_text('body')
        check(PHONE not in body, 'מדיניות ציבורית חושפת את מספר הטלפון')
        check('מדיניות פרטיות' in body, 'עמוד המדיניות ריק או חסר כותרת')

        page.goto(APP + '/login', wait_until='load')
        page.wait_for_timeout(600)
        body = page.inner_text('body')
        check('מדיניות הפרטיות' in body, 'מסך הכניסה ללא יידוע')
        check('תנאי השימוש' in body, 'מסך הכניסה ללא קישור לתנאי שימוש')
        anon.close()

        # ── מחובר ──
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
        ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(USER), 'url': APP}])
        page = ctx.new_page()

        page.goto(APP + '/privacy', wait_until='load')
        page.wait_for_timeout(1200)
        check(PHONE in page.inner_text('body'), 'למחובר אין מספר טלפון במדיניות')

        # ── יידוע ואישור ──
        page.goto(APP + '/dashboard', wait_until='load')
        page.wait_for_timeout(2500)

        # ── יידוע ואישור: מאפסים את סימון האישור ואז בודקים את הזרימה המלאה ──
        _, uid = session_for(USER)
        api(f'/rest/v1/users?id=eq.{uid}', {'privacy_accepted_version': None, 'privacy_accepted_at': None},
            method='PATCH')
        page.reload(wait_until='load')
        page.wait_for_timeout(2500)

        check('לפני שממשיכים' in page.inner_text('body'), 'היידוע לא הופיע למשתמש שלא אישר')
        btn = page.get_by_role('button', name='קראתי את שלושת המסמכים ואני מאשר')
        check(btn.count() == 1, 'אין כפתור אישור ביידוע')
        gate_text = page.inner_text('body')
        check('תנאי השימוש' in gate_text, 'היידוע לא מפנה לתנאי השימוש')
        check('הצהרת הנגישות' in gate_text, 'היידוע לא מפנה להצהרת הנגישות')
        check('אישור משפטי מחייב' in gate_text, 'היידוע ללא הצהרת אישור משפטי')
        btn.first.click()
        page.wait_for_timeout(2000)
        check('לפני שממשיכים' not in page.inner_text('body'), 'היידוע לא נסגר אחרי אישור')
        page.reload(wait_until='load')
        page.wait_for_timeout(2500)
        check('לפני שממשיכים' not in page.inner_text('body'), 'היידוע חזר אחרי רענון')

        row = api(f'/rest/v1/users?id=eq.{uid}&select=privacy_accepted_version', method='GET')
        accepted = (row[0]['privacy_accepted_version'] if isinstance(row, list) and row else None)
        check(bool(accepted), 'האישור לא נרשם במסד')
        rows = api(f'/rest/v1/users?id=eq.{uid}&select=privacy_accepted_ip') or []
        ip = (rows[0] or {}).get('privacy_accepted_ip') if rows else None
        check(ip is not None, 'האישור לא תיעד כתובת IP')

        ctx.close()
        browser.close()

    print('=' * 50)
    if failures:
        print(f'נכשלו {len(failures)} בדיקות:')
        for f in failures:
            print('  ✗', f)
        return 1

    print('בדיקות יידוע הפרטיות עברו')
    return 0


if __name__ == '__main__':
    sys.exit(main())
