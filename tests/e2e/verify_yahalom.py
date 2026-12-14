#!/usr/bin/python3
"""לומדת יהלו״ם — ארבעה פרקים: שלושה לימוד ומבחן מסכם של עשר שאלות."""
import json
import sys
import urllib.request

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for, BASE, SERVICE  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE}

U1 = ['כן. זו יכולה להיות תגובת קרב', 'הריסה תפקודית', 'היענות וקשר']
U2 = ['10–30%', 'מעצור בנשק', 'סבל מתמשך']
U3 = ['לעבור לישיבה', 'להחזיר אותו לאוריינטציה', 'בסמכותיות ובבהירות', 'אותם שלבים', 'לתדרך אותו קצר']
EXAM = ['הסבר ארוך ומפורט', 'קום. קח את הנשק', 'אוריינטציה', 'להחזיר לו שליטה', 'מי שנמצא לידו',
        'ממשיכים במשימה ומדווחים', 'עצירת הדימום', 'אותו רצף בדיוק', 'לאיים, להעניש', 'התערבות מהירה ונכונה']

fail = []


def check(name, ok, detail=''):
    print(f"  {'✓' if ok else '✗'} {name} {detail}")
    if not ok:
        fail.append(name)


def cleanup(uid):
    for t in ('exam_attempts', 'learning_progress', 'learning_enrollments', 'learning_feedback'):
        urllib.request.urlopen(urllib.request.Request(BASE + f'/rest/v1/{t}?user_id=eq.{uid}&module_key=eq.yahalom',
                                                      headers=H, method='DELETE'), timeout=30)


def pick(p, target):
    opts = p.locator('div.space-y-2 > button')
    for i in range(opts.count()):
        if target and target in opts.nth(i).inner_text():
            opts.nth(i).click()
            return
    opts.first.click()


def run_chapter(p, answers, exam=False):
    n = 0
    for _ in range(30):
        body = p.locator('body').inner_text()
        if 'הגש מבחן' in body or 'סיום הפרק' in body or 'חזרה לפרקים' in body and n > 0:
            pass
        if p.locator('video').count():
            p.evaluate("() => document.querySelector('video').dispatchEvent(new Event('ended'))")
            p.wait_for_timeout(300)
            p.get_by_role('button', name='המשך').click()
            p.wait_for_timeout(500)
            continue
        opts = p.locator('div.space-y-2 > button')
        if opts.count():
            pick(p, answers[n] if n < len(answers) else '')
            p.wait_for_timeout(300)
            n += 1
            submit = p.get_by_role('button', name='הגש מבחן')
            if submit.count() and submit.is_enabled():
                submit.click()
                p.wait_for_timeout(2500)
                break
            btn = p.get_by_role('button', name='סיום הפרק')
            if btn.count():
                btn.click()
                p.wait_for_timeout(1500)
                break
            p.get_by_role('button', name='המשך').click()
            p.wait_for_timeout(500)
            continue
        break
    return n


def main():
    uid = json.loads(urllib.request.urlopen(
        urllib.request.Request(BASE + '/rest/v1/users?select=id&personal_id=eq.9000011', headers=H), timeout=30).read())[0]['id']
    cleanup(uid)

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
        ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for('9000011'), 'url': APP}])
        p = ctx.new_page()
        p.goto(APP + '/lectures/yahalom', wait_until='commit')
        p.wait_for_timeout(5000)

        cards = p.locator('button').filter(has_text='דק׳')
        check('ארבעה פרקים ברשימה', cards.count() == 4, cards.count())
        check('פרק המבחן מסומן', 'ציון עובר 80' in p.locator('body').inner_text())

        for i, ans in enumerate([U1, U2, U3]):
            p.locator('button').filter(has_text='דק׳').nth(i).click()
            p.wait_for_timeout(1200)
            if i == 0:
                check('שאלת הפתיחה החדשה', 'האם זו יכולה להיות תגובת קרב' in p.locator('body').inner_text())
            run_chapter(p, ans)
            p.wait_for_timeout(800)

        # מבחן
        p.locator('button').filter(has_text='דק׳').nth(3).click()
        p.wait_for_timeout(1200)
        check('המבחן נפתח', 'מבחן מסכם — אפשר לשנות תשובה' in p.locator('body').inner_text())
        run_chapter(p, EXAM, exam=True)

        t = p.locator('body').inner_text()
        check('עשר שאלות במבחן', '10 תשובות נכונות' in t or 'מתוך 10' in t, t[:40].replace('\n', ' '))
        check('עבר', 'עברת את הלומדה' in t or 'כל הכבוד סיימת' in t)
        ctx.close()
        b.close()

    rows = json.loads(urllib.request.urlopen(
        urllib.request.Request(BASE + f'/rest/v1/exam_attempts?select=score,passed&user_id=eq.{uid}&module_key=eq.yahalom', headers=H), timeout=30).read())
    check('ציון נשמר', len(rows) == 1 and rows[0]['score'] == 100, rows)
    prog = json.loads(urllib.request.urlopen(
        urllib.request.Request(BASE + f'/rest/v1/learning_progress?select=unit_id&user_id=eq.{uid}&module_key=eq.yahalom', headers=H), timeout=30).read())
    check('ארבעה פרקים נרשמו', len(prog) == 4, sorted(x['unit_id'] for x in prog))

    cleanup(uid)
    print(f"\n{'כל הבדיקות עברו' if not fail else 'כשלים: ' + ', '.join(fail)}")
    sys.exit(1 if fail else 0)


if __name__ == '__main__':
    main()
