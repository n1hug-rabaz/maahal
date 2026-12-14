#!/usr/bin/python3
"""סד״פ — הגשת המבחן נשמרת, והתחלה בלי הגשה לא דורסת ציון.

שני מצבים נבדקים:
  1. הגשה מלאה → נשמרת רשומת ציון, והפרק מסומן כהושלם.
  2. כניסה למבחן חדש בלי לענות ובלי להגיש → אין רשומה חדשה, והציון
     הקודם נשאר כמו שהוא.
"""
import json
import sys
import urllib.request

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for, BASE, SERVICE  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE}
PID = '9000011'

fail = []


def check(name, ok, detail=''):
    print(f"  {'✓' if ok else '✗'} {name} {detail}")
    if not ok:
        fail.append(name)


def api(path):
    return json.loads(urllib.request.urlopen(urllib.request.Request(BASE + path, headers=H), timeout=30).read())


uid = api(f'/rest/v1/users?select=id&personal_id=eq.{PID}')[0]['id']


def attempts():
    return api(f'/rest/v1/exam_attempts?select=id,score,passed,taken_at&user_id=eq.{uid}&module_key=eq.sadap&order=taken_at.desc')


def clean():
    for t in ('exam_attempts', 'learning_progress'):
        try:
            urllib.request.urlopen(urllib.request.Request(
                BASE + f'/rest/v1/{t}?user_id=eq.{uid}&module_key=eq.sadap', headers=H, method='DELETE'), timeout=30)
        except Exception:
            pass


clean()

with sync_playwright() as pw:
    b = pw.chromium.launch()
    c = b.new_context(viewport={'width': 390, 'height': 900}, is_mobile=True)
    c.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(PID), 'url': APP}])
    p = c.new_page()

    def open_exam():
        p.goto(APP + '/lectures/sadap', wait_until='commit')
        p.wait_for_timeout(5000)
        p.locator('button').filter(has_text='מבחן מסכם').first.click()
        p.wait_for_timeout(1200)

    # ── 1. הגשה מלאה ──
    open_exam()
    for _ in range(140):
        btn = p.get_by_role('button', name='הגש מבחן')
        if btn.count() and btn.first.is_enabled():
            break
        opts = p.locator('div.space-y-2 > button')       # תשובה או שלב בסדר
        if opts.count():
            opts.first.click(); p.wait_for_timeout(120)
        nxt = p.get_by_role('button', name='המשך', exact=True)
        if nxt.count() and nxt.first.is_enabled():
            before = p.locator('text=/\d+\/\d+/').first.inner_text() if p.locator('text=/\d+\/\d+/').count() else ''
            nxt.first.click()
            for _ in range(25):                      # להמתין שהמסך באמת התחלף
                p.wait_for_timeout(80)
                now = p.locator('text=/\d+\/\d+/').first.inner_text() if p.locator('text=/\d+\/\d+/').count() else ''
                if now != before:
                    break
        else:
            p.wait_for_timeout(120)
    submit = p.get_by_role('button', name='הגש מבחן')
    if not submit.first.is_enabled():
        # חזרה אחורה וסימון כל שאלה שנותרה בלי תשובה, ואז קדימה שוב
        prev = p.get_by_role('button', name='הקודם')
        for _ in range(40):
            if not prev.count() or not prev.first.is_enabled():
                break
            opts = p.locator('div.space-y-2 > button')
            if opts.count() and 'נענתה' not in p.locator('body').inner_text():
                opts.first.click(); p.wait_for_timeout(120)
            prev.first.click(); p.wait_for_timeout(220)
        for _ in range(40):
            nxt = p.get_by_role('button', name='המשך', exact=True)
            if nxt.count() and nxt.first.is_enabled():
                nxt.first.click(); p.wait_for_timeout(220)
            else:
                break
    p.get_by_role('button', name='הגש מבחן').click()
    p.wait_for_timeout(6000)
    rows = attempts()
    check('הגשה נשמרה', len(rows) == 1, rows)
    t = p.locator('body').inner_text()
    check('מסך הסיום הוצג', 'סיימת את לומדת' in t or 'לא עברת את המבחן' in t)
    saved_score = rows[0]['score'] if rows else None

    # ── 2. כניסה חדשה בלי הגשה ──
    open_exam()
    locked_seen = False
    reached_submit = False
    for _ in range(120):
        submit = p.get_by_role('button', name='הגש מבחן')
        if submit.count():
            reached_submit = True
            if not submit.first.is_enabled():        # הכפתור מופיע בשאלה האחרונה ועדיין חסום
                opts = p.locator('div.space-y-2 > button')
                if opts.count():
                    opts.first.click(); p.wait_for_timeout(250)
            check('הגשה פעילה רק כשכל השאלות נענו', submit.first.is_enabled())
            break
        nxt = p.get_by_role('button', name='המשך', exact=True)
        if not nxt.count():
            break
        opts = p.locator('div.space-y-2 > button')
        if opts.count() and not nxt.first.is_enabled():
            locked_seen = True                       # שאלה בלי תשובה — אין המשך
            opts.first.click(); p.wait_for_timeout(200)
            check('אחרי סימון התשובה ההמשך נפתח', nxt.first.is_enabled())
        nxt.first.click(); p.wait_for_timeout(200)
    check('שאלה בלי תשובה חוסמת המשך', locked_seen)
    check('הגענו למסך ההגשה', reached_submit)
    rows2 = attempts()
    check('לא נדרס ציון', len(rows2) == 1 and rows2[0]['score'] == saved_score,
          [r['score'] for r in rows2])

    c.close(); b.close()

clean()
print(f"\n{'כל הבדיקות עברו' if not fail else 'כשלים: ' + ', '.join(fail)}")
sys.exit(1 if fail else 0)
