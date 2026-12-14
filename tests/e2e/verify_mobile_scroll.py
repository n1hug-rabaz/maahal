"""בדיקת רגרסיה: שום תוכן לא מוסתר מתחת לסרגל הניווט במובייל.

התקלה: לסרגל התחתון יש גובה קבוע, ותוכן הדף נגמר מתחתיו — ולכן הפריט האחרון
בכל מסך היה מוסתר ולא ניתן היה לגלול אליו עד הסוף.

הבדיקה מודדת שני דברים לכל מסך:
1. מבנה: בתוכן מוקצה תחתון בגובה הסרגל לפחות.
2. התנהגות: אחרי גלילה עד הסוף, הפריט האחרון אכן נראה מעל הסרגל.

הרצה: /usr/bin/python3 tests/e2e/verify_mobile_scroll.py
"""

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
from _session import cookie_for, COOKIE_NAME  # noqa: E402

BASE = 'http://127.0.0.1:3111'

CASES = [
    ('1977107', 'מפקד המגמה',
     ['/dashboard', '/my-trainings', '/soldiers', '/users', '/notifications', '/reports', '/reports/trainings', '/reports/soldiers', '/reports/mentors', '/reports/reasons', '/reports/response', '/reports/units']),
    ('3281755', 'קצין',
     ['/dashboard', '/my-trainings', '/soldiers', '/notifications']),
    ('9545328', 'חונך',
     ['/dashboard', '/my-trainings', '/soldiers']),
    ('1306562', 'משתמש',
     ['/dashboard', '/my-requests', '/lectures', '/trainings', '/orders']),
]

MEASURE = """() => {
  const nav = document.querySelector('nav.fixed');
  const navTop = nav ? nav.getBoundingClientRect().top : window.innerHeight;
  const container = document.querySelector('div.max-w-6xl');
  const padBottom = container ? parseFloat(getComputedStyle(container).paddingBottom) : 0;

  // הפריט האחרון שיש לו תוכן ממשי
  const nodes = Array.from(document.querySelectorAll('div.max-w-6xl *'))
    .filter((el) => el.children.length === 0 && (el.textContent || '').trim().length > 1);
  const last = nodes[nodes.length - 1];
  const lastBottom = last ? last.getBoundingClientRect().bottom : 0;

  return {
    navHeight: nav ? Math.round(nav.getBoundingClientRect().height) : 0,
    padBottom: Math.round(padBottom),
    lastBottom: Math.round(lastBottom),
    navTop: Math.round(navTop),
    hidden: last ? lastBottom > navTop + 1 : false,
    canScroll: document.documentElement.scrollHeight > window.innerHeight,
  };
}"""

passed = failed = 0


def check(ok: bool, what: str):
    global passed, failed
    if ok:
        passed += 1
        print(f'  ✓ {what}')
    else:
        failed += 1
        print(f'  ✗ {what}')


def main() -> int:
    with sync_playwright() as pw:
        for personal_id, label, routes in CASES:
            print(f'=== {label} ===')
            browser = pw.chromium.launch()
            ctx = browser.new_context(viewport={'width': 390, 'height': 844},
                                      is_mobile=True, has_touch=True, locale='he-IL')
            ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(personal_id),
                              'url': BASE}])
            page = ctx.new_page()

            for route in routes:
                page.goto(BASE + route, wait_until='commit')
                page.wait_for_timeout(2600)
                page.evaluate('window.scrollTo(0, document.body.scrollHeight)')
                page.wait_for_timeout(700)
                m = page.evaluate(MEASURE)

                check(m['padBottom'] >= m['navHeight'],
                      f'{route} — מוקצה מקום לסרגל ({m["padBottom"]}px מול {m["navHeight"]}px)')
                check(not m['hidden'],
                      f'{route} — הפריט האחרון נראה מעל הסרגל')
            browser.close()

    print()
    if failed:
        print(f'===== {failed} נכשלו, {passed} עברו =====')
        return 1
    print(f'===== הכל עבר ✓ ({passed} בדיקות) =====')
    return 0


if __name__ == '__main__':
    sys.exit(main())
