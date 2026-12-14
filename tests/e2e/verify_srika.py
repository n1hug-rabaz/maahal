#!/usr/bin/python3
"""לומדת סריקה — שני פרקים, תרגיל סדר, ושמירת התקדמות."""
import json
import sys
import urllib.request

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for, BASE, SERVICE  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE}
PID = '9000011'

U1 = ['הזמנת צוות יס״ר', 'מחלקת הרבנות היא המענה']
U2 = ['מול הרב הממונה', 'מבעוד מועד', 'איבטוח הזירה ואז סיור', 'הרב ועוד חייל או שניים',
      'המ״פ בשטח', 'ס״פ, אישור מוות מרופא צבאי', 'כדי לדעת כמה זמן יש', 'גובים גבולות גזרה',
      'יומן תא״ח', 'להיות מענה לסריקה']
STAGES = ['הכנה עצמית', 'העברת מקל', 'בניית תמ״צ', 'סריקה', 'נסיבות וזיהוי', 'פינוי וסגירת מעגל']
PUYAN = ['סיום איסוף וטיפול', 'מילוי טפסים', 'דיווח יציאה', 'וידוא קבלה']

fail = []


def check(name, ok, detail=''):
    print(f"  {'✓' if ok else '✗'} {name} {detail}")
    if not ok:
        fail.append(name)


def pick(p, want):
    opts = p.locator('div.space-y-2 > button')
    for i in range(opts.count()):
        if want in opts.nth(i).inner_text():
            opts.nth(i).click(); return
    opts.first.click()


def walk(p, answers, steps=None):
    n = 0
    for _ in range(60):
        # מסך סדר
        if p.get_by_role('button', name='בדוק סדר').count():
            opts = p.locator('div.space-y-2 > button')
            for want in (steps or STAGES):
                for i in range(opts.count()):
                    if want in opts.nth(i).inner_text():
                        opts.nth(i).click(); p.wait_for_timeout(80); break
            p.get_by_role('button', name='בדוק סדר').click(); p.wait_for_timeout(500)
            p.get_by_role('button', name='המשך', exact=True).click(); p.wait_for_timeout(400)
            continue
        # שאלה: עונים קודם, ורק אחר כך ממשיכים
        if p.locator('div.space-y-2 > button').count():
            pick(p, answers[n] if n < len(answers) else '')
            p.wait_for_timeout(300); n += 1
        sub = p.get_by_role('button', name='הגש מבחן')
        if sub.count() and sub.first.is_enabled():
            sub.first.click(); p.wait_for_timeout(6000); return
        done = p.get_by_role('button', name='סיום הפרק')
        if done.count() and done.first.is_enabled():
            done.first.click(); p.wait_for_timeout(1200); return
        nxt = p.get_by_role('button', name='המשך', exact=True)
        if not nxt.count() or not nxt.first.is_enabled():
            break
        nxt.first.click(); p.wait_for_timeout(350)


uid = json.loads(urllib.request.urlopen(urllib.request.Request(
    BASE + f'/rest/v1/users?select=id&personal_id=eq.{PID}', headers=H), timeout=30).read())[0]['id']
urllib.request.urlopen(urllib.request.Request(
    BASE + f'/rest/v1/learning_progress?user_id=eq.{uid}&module_key=eq.srika', headers=H, method='DELETE'), timeout=30)

with sync_playwright() as pw:
    b = pw.chromium.launch()
    c = b.new_context(viewport={'width': 390, 'height': 900}, is_mobile=True)
    c.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(PID), 'url': APP}])
    p = c.new_page()
    p.goto(APP + '/lectures/srika', wait_until='commit'); p.wait_for_timeout(5000)

    cards = p.locator('button').filter(has_text='דק׳')
    check('תשעה פרקים', cards.count() == 9, cards.count())

    for i in range(9):
        p.locator('button').filter(has_text='דק׳').nth(i).click(); p.wait_for_timeout(1300)
        walk(p, [], PUYAN if i == 7 else STAGES)   # פרק 8 (פינוי) הוא בעל מסך הסדר
        p.wait_for_timeout(800)

    t = p.locator('body').inner_text()
    check('חזר לרשימה', 'חזרה ללומדות' in t or 'סריקה' in t, t[:40].replace('\n', ' '))

    prog = json.loads(urllib.request.urlopen(urllib.request.Request(
        BASE + f'/rest/v1/learning_progress?select=unit_id&user_id=eq.{uid}&module_key=eq.srika', headers=H), timeout=30).read())
    check('תשעת הפרקים נרשמו', sorted(x['unit_id'] for x in prog) == [1,2,3,4,5,6,7,8,9], prog)

    c.close(); b.close()

urllib.request.urlopen(urllib.request.Request(
    BASE + f'/rest/v1/learning_progress?user_id=eq.{uid}&module_key=eq.srika', headers=H, method='DELETE'), timeout=30)
print(f"\n{'כל הבדיקות עברו' if not fail else 'כשלים: ' + ', '.join(fail)}")
sys.exit(1 if fail else 0)
