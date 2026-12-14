#!/usr/bin/python3
"""מבחן מסכם רב-לומדות: נעילה עד השלמת ארבע הלומדות, וציון עובר 90."""
import json
import sys
import urllib.request

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for, BASE, SERVICE  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE, 'Content-Type': 'application/json'}
PID = '9000011'
MODS = ['sadap', 'nohal-krav', 'srika', 'yahalom']

fail = []


def check(name, ok, detail=''):
    print(f"  {'✓' if ok else '✗'} {name} {detail}")
    if not ok:
        fail.append(name)


def get(path):
    return json.loads(urllib.request.urlopen(urllib.request.Request(BASE + path, headers=H), timeout=30).read())


def post(path, payload):
    req = urllib.request.Request(BASE + path, data=json.dumps(payload).encode(), headers=H, method='POST')
    return urllib.request.urlopen(req, timeout=30).read().decode()


def delete(path):
    try:
        urllib.request.urlopen(urllib.request.Request(BASE + path, headers=H, method='DELETE'), timeout=30)
    except Exception:
        pass


uid = get(f'/rest/v1/users?select=id&personal_id=eq.{PID}')[0]['id']
keys = ','.join(MODS + ['exam'])


def clean():
    delete(f'/rest/v1/exam_attempts?user_id=eq.{uid}&module_key=in.({keys})')
    delete(f'/rest/v1/learning_enrollments?user_id=eq.{uid}&module_key=in.({keys})')
    delete(f'/rest/v1/learning_progress?user_id=eq.{uid}&module_key=in.({keys})')


clean()

with sync_playwright() as pw:
    b = pw.chromium.launch()
    c = b.new_context(viewport={'width': 390, 'height': 900}, is_mobile=True)
    c.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(PID), 'url': APP}])
    p = c.new_page()

    # 1. נעול
    p.goto(APP + '/lectures/exam', wait_until='commit'); p.wait_for_timeout(6000)
    t = p.locator('body').inner_text()
    check('נעול לפני השלמה', 'המבחן ייפתח לאחר השלמת כל הלומדות' in t)
    check('מפרט מה חסר', t.count('סריקה') >= 1 and 'נוהל קרב' in t)

    # 2. משלימים את ארבע הלומדות (נתוני בדיקה)
    now = '2026-10-19T00:00:00+00:00'
    for k in MODS:
        post('/rest/v1/learning_enrollments', {'user_id': uid, 'module_key': k, 'completed_at': now})
        post('/rest/v1/exam_attempts', {'user_id': uid, 'module_key': k, 'score': 90, 'passed': True})

    p.goto(APP + '/lectures/exam', wait_until='commit'); p.wait_for_timeout(7000)
    t = p.locator('body').inner_text()
    check('נפתח אחרי השלמת הכל', 'מבחן מסכם' in t and 'ציון עובר 90' in t, t[:60].replace('\n', ' '))
    p.locator('button').filter(has_text='דק׳').first.click(); p.wait_for_timeout(1500)
    check('המבחן במצב הגשה', 'אפשר לשנות תשובה' in p.locator('body').inner_text())

    # 3. מילוי הגשה
    for _ in range(80):
        opts = p.locator('div.space-y-2 > button')
        if opts.count():
            opts.first.click(); p.wait_for_timeout(120)
        sub = p.get_by_role('button', name='הגש מבחן')
        if sub.count() and sub.first.is_enabled():
            sub.first.click(); p.wait_for_timeout(6000); break
        p.get_by_role('button', name='המשך', exact=True).click(); p.wait_for_timeout(250)

    rows = get(f'/rest/v1/exam_attempts?select=score,passed&user_id=eq.{uid}&module_key=eq.exam')
    check('ההגשה נשמרה', len(rows) == 1, rows)

    c.close(); b.close()

clean()
print(f"\n{'כל הבדיקות עברו' if not fail else 'כשלים: ' + ', '.join(fail)}")
sys.exit(1 if fail else 0)
