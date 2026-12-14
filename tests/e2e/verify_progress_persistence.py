#!/usr/bin/python3
"""התקדמות לא נעלמת: נשמרת בשרת, נטענת מחדש, ופותחת את המבחן הרב-לומדות."""
import json
import sys
import urllib.request

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for, BASE, SERVICE  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE, 'Content-Type': 'application/json'}
PID = '9000011'
fail = []


def check(name, ok, detail=''):
    print(f"  {'✓' if ok else '✗'} {name} {detail}")
    if not ok:
        fail.append(name)


uid = json.loads(urllib.request.urlopen(urllib.request.Request(
    BASE + f'/rest/v1/users?select=id&personal_id=eq.{PID}', headers=H), timeout=30).read())[0]['id']


def clean():
    for t in ('learning_progress', 'learning_enrollments', 'exam_attempts'):
        try:
            urllib.request.urlopen(urllib.request.Request(
                BASE + f'/rest/v1/{t}?user_id=eq.{uid}', headers=H, method='DELETE'), timeout=30)
        except Exception:
            pass


def post(path, payload, conflict=None):
    h = dict(H)
    url = BASE + path + (f'?on_conflict={conflict}' if conflict else '')
    if conflict:
        h['Prefer'] = 'resolution=merge-duplicates'
    urllib.request.urlopen(urllib.request.Request(
        url, data=json.dumps(payload).encode(), headers=h, method='POST'), timeout=30)


def progress():
    return json.loads(urllib.request.urlopen(urllib.request.Request(
        BASE + f'/rest/v1/learning_progress?select=module_key,unit_id&user_id=eq.{uid}', headers=H), timeout=30).read())


clean()

with sync_playwright() as pw:
    b = pw.chromium.launch()
    c = b.new_context(viewport={'width': 390, 'height': 900}, is_mobile=True)
    c.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(PID), 'url': APP}])
    p = c.new_page()

    # 1. סיום פרק בסריקה
    p.goto(APP + '/lectures/srika', wait_until='commit'); p.wait_for_timeout(5000)
    p.locator('button').filter(has_text='דק׳').first.click(); p.wait_for_timeout(1300)
    for _ in range(30):
        opts = p.locator('div.space-y-2 > button')
        if opts.count():
            opts.first.click(); p.wait_for_timeout(150)
        done = p.get_by_role('button', name='סיום הפרק')
        if done.count() and done.first.is_enabled():
            done.first.click(); p.wait_for_timeout(1500); break
        p.get_by_role('button', name='המשך', exact=True).click(); p.wait_for_timeout(250)

    rows = progress()
    check('הפרק נשמר בשרת', any(r['module_key'] == 'srika' for r in rows), rows[:2])

    # 2. רענון — הפרק נשאר מסומן
    p.reload(wait_until='commit'); p.wait_for_timeout(6000)
    body = p.locator('body').inner_text()
    check('אחרי רענון ההתקדמות נשמרת', '1/9' in body or 'הושלם' in body, body[:60].replace('\n', ' '))

    c.close(); b.close()

# 3. שער המבחן נפתח לפי 100% התקדמות, גם בלי רשומת הרשמה
full = {'sadap': 8, 'nohal-krav': 9, 'srika': 9, 'yahalom': 4}
for mod, n in full.items():
    for u in range(1, n + 1):
        post('/rest/v1/learning_progress', {'user_id': uid, 'module_key': mod, 'unit_id': u}, 'user_id,module_key,unit_id')
    post('/rest/v1/exam_attempts', {'user_id': uid, 'module_key': mod, 'score': 90, 'passed': True})

with sync_playwright() as pw:
    b = pw.chromium.launch()
    c = b.new_context(viewport={'width': 390, 'height': 900}, is_mobile=True)
    c.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(PID), 'url': APP}])
    p = c.new_page()
    p.goto(APP + '/lectures/exam', wait_until='commit'); p.wait_for_timeout(7000)
    t = p.locator('body').inner_text()
    check('השער נפתח מתוך התקדמות מלאה', 'ציון עובר 90' in t and 'ייפתח' not in t, t[:60].replace('\n', ' '))
    c.close(); b.close()

clean()
print(f"\n{'כל הבדיקות עברו' if not fail else 'כשלים: ' + ', '.join(fail)}")
sys.exit(1 if fail else 0)
