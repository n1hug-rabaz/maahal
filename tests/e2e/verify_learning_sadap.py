"""לומדת סד''פ — מעבר מלא: כל מסך, בלי שגיאות JS, בלי גלישה, יעדי נגיעה תקינים.

הבדיקה נגזרת מהנתונים ולא ממספרים קבועים: מספר המסכים בכל פרק נקרא מהנגן עצמו
("פרק X מתוך Y · i/n"), ולכן הוספת תוכן מאריכה אותה ואינה שוברת אותה.

הכניסה היא <קוד>@maal.com (מיגרציה 051). ברירת המחדל — חשבון הדגמה; אפשר
לעקוף ב-MAAL_TEST_PID. הבדיקה מנקה אחריה רק את מה שהיא עצמה כתבה.
"""
import json
import os
import re
import sys
import urllib.request

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, E, cookie_for, session_object, BASE as SB_URL  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = os.environ.get('APP_URL', 'http://127.0.0.1:3111')
URL = APP + '/lectures/sadap'
TEST_PID = os.environ.get('MAAL_TEST_PID', '9000011')
SERVICE = E['SUPABASE_SERVICE_ROLE_KEY']
checks = []

SMALL_TARGETS_JS = """() => [...document.querySelectorAll('button, a')].filter(el => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && (r.height < 40 || r.width < 40);
}).map(el => (el.innerText || el.getAttribute('aria-label') || 'ללא שם').trim().slice(0, 24))"""


def chk(cond, label):
    checks.append((bool(cond), label))


def _svc(path, method='GET'):
    req = urllib.request.Request(
        SB_URL + path, method=method,
        headers={'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE,
                 'Content-Type': 'application/json', 'Prefer': 'return=minimal'},
    )
    body = urllib.request.urlopen(req).read()
    return json.loads(body) if body else None


# חשבון שיש לו זהות ב-auth בלי פרופיל ב-public.users לא יכול לכתוב דבר,
# וההגשה לא תגיע למסך ציון. עוצרים כאן עם הסיבה האמיתית במקום להיתקע.
TEST_UID = session_object(TEST_PID)['user']['id']
if not _svc(f'/rest/v1/users?id=eq.{TEST_UID}&select=id'):
    print(f'  ✗ לחשבון {TEST_PID} אין שורת public.users — כל כתיבה נופלת על FK.')
    sys.exit(2)

_progress_path = f'/rest/v1/learning_progress?user_id=eq.{TEST_UID}&module_key=eq.sadap'
_before_units = {r['unit_id'] for r in _svc(_progress_path + '&select=unit_id')}
_before_attempts = _svc(
    f'/rest/v1/exam_attempts?user_id=eq.{TEST_UID}&module_key=eq.sadap&select=id&order=taken_at.asc') or []

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='he-IL')
    ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(TEST_PID), 'url': APP}])
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)[:100]))

    page.goto(URL, wait_until='commit')
    page.wait_for_timeout(4000)
    chk(page.locator('h1').count() == 1, 'מסך הפרקים נטען')
    chk(page.locator('button.group').count() >= 2, 'רשימת הפרקים מרונדרת')

    page.locator('button.group').first.click()
    page.wait_for_timeout(1200)

    visited = 0
    units = {}            # unit_id -> (max 0-based index seen, declared screens)
    reached_score = False
    for _ in range(600):
        body = page.locator('body').inner_text()
        if 'סיימת את לומדת' in body or 'לא עברת את המבחן' in body:
            reached_score = True
            break

        progress = re.search(r'פרק (\d+) מתוך \d+ · (\d+)/(\d+)', body)
        if progress is None:
            # רשימת הפרקים — נכנסים לפרק הבא שלא הושלם
            rows = page.locator('button.group')
            if rows.count() == 0:
                break
            target_row = None
            for i in range(rows.count()):
                if 'הושלם' not in rows.nth(i).inner_text():
                    target_row = rows.nth(i)
                    break
            if target_row is None:
                break
            target_row.click()
            page.wait_for_timeout(900)
            continue

        visited += 1
        tag = f'מסך {visited}'
        chk(len(body.strip()) > 40, f'תוכן לא ריק · {tag}')
        chk(not page.evaluate('document.documentElement.scrollWidth > window.innerWidth'), f'בלי גלישה · {tag}')
        small = page.evaluate(SMALL_TARGETS_JS)
        chk(len(small) == 0, f'יעדי נגיעה 40px+ · {tag} {small[:3]}')
        chk(page.locator('a[href="/lectures"], button:has-text("חזרה לפרקים")').count() >= 1, f'כפתור חזרה · {tag}')

        unit_id, idx, total = int(progress.group(1)), int(progress.group(2)), int(progress.group(3))
        seen, _ = units.get(unit_id, (0, 0))
        units[unit_id] = (max(seen, idx), total)

        # "הקודם" נע בתוך הפרק בלבד — בכרטיס הראשון של כל פרק הוא חסום
        prev_btn = page.get_by_role('button', name='הקודם', exact=True)
        chk(prev_btn.count() == 1, f'כפתור הקודם קיים · {tag}')
        if prev_btn.count() == 1:
            if idx == 1:
                chk(prev_btn.first.is_disabled(), f'הקודם חסום בכרטיס הראשון · פרק {unit_id}')
            else:
                chk(prev_btn.first.is_enabled(), f'הקודם פעיל בתוך הפרק · פרק {unit_id} מסך {idx}')

        opts = page.locator('div.space-y-2 > button')
        order_check = page.locator('button').filter(has_text='בדוק סדר')
        if order_check.count():
            # הסדר הנכון הוא סדר הצעדים במקור — הוא מסומן ב-data-step-index.
            steps = page.evaluate(
                "() => Array.from(document.querySelectorAll('[data-step-index]'))"
                ".map(e => Number(e.getAttribute('data-step-index'))).sort((a,b) => a-b)")
            for idx in steps:
                page.locator(f'[data-step-index="{idx}"]').click()
                page.wait_for_timeout(60)
            order_check.first.click()
            page.wait_for_timeout(250)
        elif opts.count():
            opts.first.click()
            page.wait_for_timeout(150)

        target = None
        label = ''
        for name in ('המשך', 'סיום הפרק', 'הגש מבחן'):
            locator = page.get_by_role('button', name=name, exact=True)
            if locator.count():
                target = locator.last
                label = name
                break
        if target is None:
            break

        # שער המענה: כרטיס שאלה חוסם "המשך" עד סימון תשובה. אם הכפתור חסום,
        # מסמנים תשובה (או משלימים סדר) ואז ממשיכים — אחרת ההמתנה נופלת על כפתור חסום.
        for _ in range(3):
            if target.is_enabled():
                break
            choices = page.locator('div.space-y-2 > button')
            if choices.count():
                choices.first.click(); page.wait_for_timeout(180)
            else:
                page.wait_for_timeout(150)
        target.click(timeout=8000)
        page.wait_for_timeout(350)
        if label == 'הגש מבחן':
            try:
                page.wait_for_function(
                    "() => /סיימת את לומדת|לא עברת את המבחן/.test(document.body.innerText)",
                    timeout=25000)
            except Exception:
                pass

    chk(visited > 0, f'נצפו {visited} מסכים')
    chk(reached_score, 'המעבר הסתיים במסך ציון')
    chk(len(units) >= 2, f'נקראו מספרי המסכים של {len(units)} פרקים')
    missing = [f'פרק {u}: {s + 1}/{n}' for u, (s, n) in units.items() if s + 1 < n]
    chk(not missing, f'כל מסך בכל פרק נצפה ({len(units)} פרקים) {missing[:3]}')
    chk(visited >= sum(n for _, n in units.values()), f'{visited} מסכים מול {sum(n for _, n in units.values())} מוצהרים')
    chk(len(errors) == 0, f'אפס שגיאות JavaScript {errors[:1]}')

    browser.close()

# ניקוי: מוחקים רק את שורות ההתקדמות והניסיון שהבדיקה הוסיפה
_after_units = {r['unit_id'] for r in _svc(_progress_path + '&select=unit_id')}
_added = sorted(_after_units - _before_units)
if _added:
    _svc(_progress_path + f'&unit_id=in.({",".join(str(u) for u in _added)})', method='DELETE')
_attempts_now = _svc(
    f'/rest/v1/exam_attempts?user_id=eq.{TEST_UID}&module_key=eq.sadap&select=id&order=taken_at.asc') or []
for row in _attempts_now[len(_before_attempts):]:
    _svc(f"/rest/v1/exam_attempts?id=eq.{row['id']}", method='DELETE')

passed = sum(1 for ok, _ in checks if ok)
for ok, label in checks:
    if not ok:
        print(f'  ✗ {label}')
print(f'===== {passed}/{len(checks)} בדיקות עברו ' + ('✓ =====' if passed == len(checks) else '✗ ====='))
sys.exit(0 if passed == len(checks) else 1)
