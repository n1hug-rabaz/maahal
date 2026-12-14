#!/usr/bin/python3
"""התקדמות לומדות: פרק שסומן כהושלם נשאר מסומן אחרי יציאה וחזרה.

רץ על שני המודולים (סד״פ ויהלו״ם) כדי שהבאג לא יחזור באף אחד מהם.
"""
import json
import sys
import urllib.request

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for, BASE, SERVICE  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE}
fail = []


def check(name, ok, detail=''):
    print(f"  {'✓' if ok else '✗'} {name} {detail}")
    if not ok:
        fail.append(name)


def rows(uid, mod):
    d = json.loads(urllib.request.urlopen(urllib.request.Request(
        BASE + f'/rest/v1/learning_progress?select=unit_id&user_id=eq.{uid}&module_key=eq.{mod}', headers=H), timeout=30).read())
    return sorted(x['unit_id'] for x in d)


def clear(uid, mod):
    urllib.request.urlopen(urllib.request.Request(
        BASE + f'/rest/v1/learning_progress?user_id=eq.{uid}&module_key=eq.{mod}', headers=H, method='DELETE'), timeout=30)


def main():
    uid = json.loads(urllib.request.urlopen(urllib.request.Request(
        BASE + '/rest/v1/users?select=id&personal_id=eq.9000011', headers=H), timeout=30).read())[0]['id']

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
        ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for('9000011'), 'url': APP}])
        p = ctx.new_page()

        # ── סד״פ ──
        clear(uid, 'sadap')
        p.goto(APP + '/lectures/sadap', wait_until='commit'); p.wait_for_timeout(6000)
        p.locator('button, a').filter(has_text='שרשרת הפינוי').first.click(); p.wait_for_timeout(2000)
        for _ in range(10):
            if p.get_by_role('button', name='סיום הפרק').count():
                p.get_by_role('button', name='סיום הפרק').click(); p.wait_for_timeout(2500); break
            n = p.get_by_role('button', name='המשך')
            if not n.count():
                break
            n.first.click(); p.wait_for_timeout(600)
        check('סד״פ: השורה נשמרה בשרת', rows(uid, 'sadap') == [6], rows(uid, 'sadap'))

        p.goto(APP + '/lectures', wait_until='commit'); p.wait_for_timeout(2000)
        p.goto(APP + '/lectures/sadap', wait_until='commit'); p.wait_for_timeout(6000)
        body = p.locator('body').inner_text()
        i = body.find('שרשרת הפינוי')
        check('סד״פ: מסומן הושלם אחרי חזרה', 'הושלם' in body[i:i + 60], body[i:i + 40].replace('\n', ' '))

        # ── יהלו״ם ──
        clear(uid, 'yahalom')
        p.goto(APP + '/lectures/yahalom', wait_until='commit'); p.wait_for_timeout(5000)
        p.locator('button').filter(has_text='דק׳').first.click(); p.wait_for_timeout(1200)
        for _ in range(20):
            if p.locator('video').count():
                p.evaluate("() => document.querySelector('video').dispatchEvent(new Event('ended'))")
                p.wait_for_timeout(300)
                p.get_by_role('button', name='המשך').click(); p.wait_for_timeout(400)
                continue
            opts = p.locator('div.space-y-2 > button')
            if opts.count():
                opts.first.click(); p.wait_for_timeout(300)
                done = p.get_by_role('button', name='סיום הפרק')
                if done.count():
                    done.click(); p.wait_for_timeout(2000); break
                p.get_by_role('button', name='המשך').click(); p.wait_for_timeout(400)
            else:
                break
        check('יהלו״ם: השורה נשמרה בשרת', rows(uid, 'yahalom') == [1], rows(uid, 'yahalom'))

        p.goto(APP + '/lectures', wait_until='commit'); p.wait_for_timeout(2000)
        p.goto(APP + '/lectures/yahalom', wait_until='commit'); p.wait_for_timeout(5000)
        check('יהלו״ם: המונה מציג 1/4', '1/4' in p.locator('body').inner_text())

        ctx.close(); b.close()

    clear(uid, 'sadap')
    clear(uid, 'yahalom')
    print(f"\n{'כל הבדיקות עברו' if not fail else 'כשלים: ' + ', '.join(fail)}")
    sys.exit(1 if fail else 0)


if __name__ == '__main__':
    main()
