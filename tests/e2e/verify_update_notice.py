#!/usr/bin/python3
"""בדיקת הודעת עדכון גרסה — שההתראה לא נכנסת ללופ.

הבאג שנבדק: ההודעה הופיעה, המשתמש לחץ "עדכן עכשיו", ואחרי העדכון היא
חזרה מיד. שלוש התנהגויות נבדקות כאן:

  1. ההודעה לא מוצגת על סמך בדיקה אחת — ממתינים לאישור שני (8 שניות).
  2. לחיצה על "עדכן עכשיו" מנווטת לכתובת עם פרמטר `_v`, כדי לאלץ שליפה
     מהרשת גם כשהאפליקציה מותקנת ומגישה מעטפת שמורה.
  3. אם הדפדפן נשאר על אותה גרסה אחרי עדכון — מוצגת הודעת "סגור ופתח",
     ולא אותו כפתור שוב.

הבדיקה מזייפת את `/api/version` דרך ניתוב הבקשות, ולכן אינה תלויה בפריסה.

הרצה: /usr/bin/python3 tests/e2e/verify_update_notice.py
"""
import json
import sys

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
USER = '2789584'
FAKE_ID = 'ffff9999ffff9999ffff9999ffff9999ffff9999'

failures = []


def check(cond, msg):
    if not cond:
        failures.append(msg)


def main() -> int:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
        ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(USER), 'url': APP}])

        # ── 1. אין הודעה על בדיקה אחת ──
        page = ctx.new_page()
        page.route('**/api/version', lambda route: route.fulfill(
            status=200, content_type='application/json', body=json.dumps({'id': FAKE_ID, 'env': 'production'})))
        page.goto(APP + '/dashboard', wait_until='load')
        page.wait_for_timeout(3000)
        check('גרסה חדשה זמינה' not in page.inner_text('body'),
              'ההודעה הופיעה מיד אחרי בדיקה אחת, בלי אישור שני')

        # ── 2. אחרי אישור שני היא מופיעה ──
        page.wait_for_timeout(7000)
        body = page.inner_text('body')
        check('גרסה חדשה זמינה' in body, 'ההודעה לא הופיעה אחרי אישור שני')

        # ── 3. לחיצה מנווטת עם פרמטר Cache-busting ──
        if 'גרסה חדשה זמינה' in body:
            page.get_by_role('button', name='עדכן עכשיו').click()
            page.wait_for_timeout(2500)
            check('_v=' in page.url, f'העדכון לא הוסיף פרמטר Cache-busting (url={page.url})')

        page.close()

        # ── 4. עדכון שלא תפס: מודיעים לסגור ולפתוח, לא מציגים שוב את הכפתור ──
        # הקשר הקודם כבר הריץ service worker, ובקשות שדרכו אינן ניתנות לזיוף —
        # לכן סצנה זו רצה בהקשר נקי.
        ctx.close()
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
        ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(USER), 'url': APP}])
        page2 = ctx.new_page()
        page2.route('**/api/version', lambda route: route.fulfill(
            status=200, content_type='application/json', body=json.dumps({'id': FAKE_ID, 'env': 'production'})))
        page2.add_init_script(f"sessionStorage.setItem('maal-updated-to', '{FAKE_ID}')")
        page2.goto(APP + '/dashboard', wait_until='load')
        page2.wait_for_timeout(11000)
        txt = page2.inner_text('body')
        check('סגור את האפליקציה' in txt, 'אין הודעת "סגור ופתח" כשהעדכון לא תפס')
        check('עדכן עכשיו' not in txt, 'הכפתור חזר למרות שהעדכון כבר נוסה')
        page2.close()

        browser.close()

    print('=' * 50)
    if failures:
        print(f'נכשלו {len(failures)} בדיקות:')
        for f in failures:
            print('  ✗', f)
        return 1

    print('בדיקות הודעת העדכון עברו')
    return 0


if __name__ == '__main__':
    sys.exit(main())
