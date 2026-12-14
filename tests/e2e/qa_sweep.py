#!/usr/bin/python3
"""סבב ציד באגים E2E — קורא בלבד, לא משנה נתונים.

עובר על כל תפקיד, כל מסך וכל זרימה מרכזית, ואוסף ממצאים לקובץ.
אינו מתקן דבר; מפיק חומר לדוח.
"""
import json
import re
import sys

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
ROLES = [('1977107', 'מפקד מגמה'), ('2789584', 'מגמת הרבנות'), ('3281755', 'קצין'),
         ('9545328', 'חונך'), ('9000011', 'משתמש')]
PAGES = ['/dashboard', '/my-trainings', '/trainings', '/soldiers', '/reports',
         '/reports/feedback', '/reports/completion', '/reports/zones', '/reports/units',
         '/reports/trainings', '/reports/reasons', '/reports/response', '/decisions',
         '/password-requests', '/notifications', '/lectures']
RESTRICTED = {'משתמש': ['/users', '/decisions', '/password-requests'],
              'חונך': ['/users', '/decisions', '/password-requests']}
EN = ['north', 'south', 'center', 'home', 'field', 'simulator', 'classroom',
      'urban', 'shooting', 'pending', 'approved', 'rejected', 'cancelled', 'instructor']

findings = []


def add(severity, title, where, detail):
    findings.append({'severity': severity, 'title': title, 'where': where, 'detail': detail})


def body(page):
    return page.locator('body').inner_text()


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for pid, role in ROLES:
            ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
            ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(pid), 'url': APP}])
            page = ctx.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)[:120]))

            for path in PAGES:
                try:
                    page.goto(APP + path, wait_until='commit', timeout=25000)
                    page.wait_for_timeout(3200)
                except Exception as e:
                    add('high', f'מסך לא נטען: {path}', role, str(e)[:120])
                    continue

                t = body(page)
                if len(t) < 40 or 'Application error' in t:
                    add('critical', f'מסך ריק או קריסה: {path}', role, t[:80])

                # גלישה אופקית במובייל
                try:
                    over = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')
                    if over and over > 2:
                        add('medium', f'גלישה אופקית {over}px', f'{role} · {path}', '')
                except Exception:
                    pass

                # אנגלית שדלפה
                for w in EN:
                    if re.search(r'(?<![A-Za-z])' + w + r'(?![A-Za-z])', t):
                        add('medium', f'מונח באנגלית: {w}', f'{role} · {path}', '')
                        break

            # הרשאות: דפים שאסורים לתפקיד
            for path in RESTRICTED.get(role, []):
                page.goto(APP + path, wait_until='commit')
                page.wait_for_timeout(3000)
                if page.url.rstrip('/').endswith(path) and len(body(page)) > 200:
                    add('high', f'גישה לדף מוגבל: {path}', role, page.url)

            if errors:
                add('high', 'שגיאות JavaScript', role, '; '.join(errors[:2]))

            ctx.close()
        browser.close()

    with open('/tmp/qa_findings.json', 'w') as f:
        json.dump(findings, f, ensure_ascii=False, indent=1)

    print(f'\nממצאים: {len(findings)}')
    for f in findings:
        print(f"  [{f['severity']}] {f['title']} — {f['where']} {f['detail'][:60]}")
    return 1 if findings else 0


if __name__ == '__main__':
    raise SystemExit(main())
