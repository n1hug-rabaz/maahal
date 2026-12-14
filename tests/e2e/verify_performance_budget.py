#!/usr/bin/python3
"""תקציב ביצועים — בדיקה שנכשלת כשמסך מאט או מתחיל לבקש נתונים שוב.

למה זה קיים: תיקוני הביצועים הקודמים החזיקו עד השינוי הבא. בלי בדיקה
שנכשלת, מסך חדש או שינוי קטן מחזירים את הבקשות ואת הקפיצות בשקט.

מה נמדד בכל מסך, בכל כניסה:
  1. זמן התייצבות — מהקליק עד התנועה האחרונה בתוכן (ms)
  2. מספר בקשות נתונים מהדפדפן ל-Supabase — התקציב הוא אפס במסכים
     שכבר עברו לטעינה מהשרת
  3. מספר גלי תוכן — כמה חלונות של 100ms עם שינויי DOM

התקציבים נגזרים מהמדידות בפועל, עם מרווח:
  · כניסה ראשונה: עד 900ms (נמדד 425–500)
  · מעבר חוזר: עד 250ms (נמדד 37–55)
  · בקשות נתונים מהדפדפן: 0
  · גלי תוכן: עד 2

הרצה: /usr/bin/python3 tests/e2e/verify_performance_budget.py
"""
import sys

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
USER = '2789584'

# מסכים שעברו לטעינה מהשרת — אסור שהם יבקשו נתונים מהדפדפן
SCREENS = ['/dashboard', '/soldiers', '/my-trainings', '/reports/trainings', '/lectures',
           '/trainings', '/password-requests']

# כל מסך באפליקציה — נבדק בטעינה ישירה שאף אחד מהם לא מבקש נתונים מהדפדפן
ALL_ROUTES = [
    '/dashboard', '/soldiers', '/my-trainings', '/users', '/decisions', '/my-requests',
    '/notifications', '/book-training', '/trainings', '/lectures', '/password-requests',
    '/reports/trainings', '/reports/completion', '/reports/feedback', '/reports/soldiers',
    '/reports/zones', '/reports/units', '/reports/reasons', '/reports/response',
    '/lectures/sadap', '/lectures/srika', '/lectures/nohal-krav', '/lectures/yahalom', '/lectures/exam',
]

FIRST_BUDGET_MS = 900
REPEAT_BUDGET_MS = 250
MAX_WAVES = 2

INIT = """
window.__t0 = 0; window.__marks = [];
window.__resetClock = () => { window.__t0 = performance.now(); window.__marks = []; };
window.__resStart = 0;
window.__markResources = () => { window.__resStart = performance.getEntriesByType('resource').length; };
// נצפה רק אזור התוכן: שינוי בהדר או בפעמון אינו "גל תוכן" שהמשתמש רואה.
(function attach() {
  const target = document.querySelector('[data-testid=app-main]');
  if (!target) { return setTimeout(attach, 10); }
  new MutationObserver(() => { window.__marks.push(performance.now()); })
    .observe(target, { subtree: true, childList: true, characterData: true, attributes: true });
})();
"""

COLLECT = """() => {
  const t0 = window.__t0;
  const marks = window.__marks.map(t => t - t0).filter(t => t >= 0);
  const buckets = new Set();
  for (const t of marks) buckets.add(Math.floor(t / 100));
  const res = performance.getEntriesByType('resource').slice(window.__resStart);
  const supabase = res.filter(e => e.name.includes('supabase.co')).length;
  return {
    settle: marks.length ? Math.round(Math.max(...marks)) : null,
    waves: buckets.size,
    supabase,
  };
}"""


def measure(page, link_selector):
    page.evaluate('window.__resetClock(); window.__markResources();')
    page.locator(link_selector).first.click()
    page.wait_for_timeout(2500)
    return page.evaluate(COLLECT)


def main() -> int:
    failures = []

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        # דסקטופ: תפריט הצד מציג את כל היעדים, ולכן אפשר למדוד מעבר אמיתי
        # בין מסכים בכל אחד מהם (במובייל חלקם בתוך תפריט "עוד").
        ctx = browser.new_context(viewport={'width': 1280, 'height': 900})
        ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(USER), 'url': APP}])
        page = ctx.new_page()
        page.add_init_script(INIT)
        page.goto(APP + '/dashboard', wait_until='load')
        page.wait_for_timeout(3000)

        for screen in SCREENS:
            # אי אפשר למדוד מעבר אל המסך שאנחנו כבר נמצאים בו
            if screen == '/dashboard' and '/dashboard' in page.url:
                measure(page, 'a[href="/soldiers"]:visible')

            # כניסה ראשונה
            first = measure(page, f'a[href="{screen}"]:visible')
            if first['settle'] is None or first['settle'] > FIRST_BUDGET_MS:
                failures.append(f'{screen}: כניסה ראשונה {first["settle"]}ms (תקציב {FIRST_BUDGET_MS}ms)')
            if first['supabase'] > 0:
                failures.append(f'{screen}: {first["supabase"]} בקשות נתונים מהדפדפן (תקציב 0)')
            if first['waves'] > MAX_WAVES:
                failures.append(f'{screen}: {first["waves"]} גלי תוכן (תקציב {MAX_WAVES})')
            print(f'{screen:<22} ראשונה {str(first["settle"]):>5}ms  גלים {first["waves"]}  '
                  f'בקשות נתונים {first["supabase"]}')

            # חזרה למסך — מעבר לקוח, לא טעינה מחדש. זה מה שהמשתמש עושה.
            if screen == '/dashboard':
                measure(page, 'a[href="/soldiers"]:visible')
            else:
                measure(page, 'a[href="/dashboard"]:visible')
            repeat = measure(page, f'a[href="{screen}"]:visible')
            if repeat['settle'] is None or repeat['settle'] > REPEAT_BUDGET_MS:
                failures.append(f'{screen}: מעבר חוזר {repeat["settle"]}ms (תקציב {REPEAT_BUDGET_MS}ms)')
            if repeat['supabase'] > 0:
                failures.append(f'{screen}: מעבר חוזר שלח {repeat["supabase"]} בקשות נתונים')
            print(f'{"":<22} חוזר  {str(repeat["settle"]):>5}ms  גלים {repeat["waves"]}  '
                  f'בקשות נתונים {repeat["supabase"]}')

        # ── סריקה מלאה: כל מסך בטעינה ישירה ──
        print('\n--- סריקת כל המסכים ---')
        for route in ALL_ROUTES:
            page.goto(APP + route, wait_until='load')
            page.wait_for_timeout(1800)
            requests = page.evaluate(
                "() => performance.getEntriesByType('resource')"
                ".filter(e => e.name.includes('supabase.co')).length"
            )
            if requests:
                failures.append(f'{route}: {requests} בקשות נתונים מהדפדפן בטעינה ישירה')
            print(f'{route:<26} בקשות נתונים {requests}')

        browser.close()

    print('\n' + '=' * 50)
    if failures:
        print(f'נכשלו {len(failures)} בדיקות תקציב:')
        for f in failures:
            print('  ✗', f)
        return 1

    print('כל המסכים עומדים בתקציב הביצועים')
    return 0


if __name__ == '__main__':
    sys.exit(main())
