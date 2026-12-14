#!/usr/bin/python3
"""מסך 'סדר': הודעת הטעות חייבת להתאים לשאלה, לא לפרק אחר."""
import sys

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
fail = []


def check(name, ok, detail=''):
    print(f"  {'✓' if ok else '✗'} {name} {detail}")
    if not ok:
        fail.append(name)


def open_module(p, path, chapter_idx):
    p.goto(APP + path, wait_until='commit'); p.wait_for_timeout(4500)
    p.locator('button').filter(has_text='דק׳').nth(chapter_idx).click(); p.wait_for_timeout(1500)


def reach_order(p):
    for _ in range(12):
        if p.get_by_role('button', name='בדוק סדר').count():
            return True
        opts = p.locator('div.space-y-2 > button')
        if opts.count():
            opts.first.click(); p.wait_for_timeout(200)
        nxt = p.get_by_role('button', name='המשך', exact=True)
        if not nxt.count() or not nxt.first.is_enabled():
            return False
        nxt.first.click(); p.wait_for_timeout(300)
    return False


def wrong_order(p):
    """בוחר את הצעדים בסדר הפוך — בהכרח לא נכון."""
    opts = p.locator('div.space-y-2 > button')
    n = opts.count()
    for i in range(n - 1, -1, -1):
        opts.nth(i).click(); p.wait_for_timeout(80)
    p.get_by_role('button', name='בדוק סדר').click(); p.wait_for_timeout(700)
    return p.locator('body').inner_text()


with sync_playwright() as pw:
    b = pw.chromium.launch()
    c = b.new_context(viewport={'width': 390, 'height': 900}, is_mobile=True)
    c.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for('9000011'), 'url': APP}])
    p = c.new_page()

    # סריקה — שלבי הסריקה
    open_module(p, '/lectures/srika', 1)
    check('סריקה: הגיע למסך סדר', reach_order(p))
    t = wrong_order(p)
    check('סריקה: הודעה על שלבי הסריקה', 'מההכנה העצמית ועד סגירת המעגל' in t)
    check('סריקה: אין אזכור לשרשרת הפינוי', 'מרכז הצבי' not in t)

    # סריקה — שלבי הפינוי (פרק 8 אחרי איחוד פרק השרטוטים)
    open_module(p, '/lectures/srika', 7)
    check('פינוי: הגיע למסך סדר', reach_order(p))
    t = wrong_order(p)
    check('פינוי: הודעה על שלבי הפינוי', 'מסיום האיסוף ועד וידוא הקבלה' in t)

    # נוהל קרב — שרשרת הפינוי
    open_module(p, '/lectures/nohal-krav', 1)
    check('נוהל קרב: הגיע למסך סדר', reach_order(p))
    t = wrong_order(p)
    check('נוהל קרב: הודעה על השרשרת', 'מנקודת הנפילה ועד מרכז הצבי' in t)

    # סד״פ — סדר הסד״פ
    open_module(p, '/lectures/sadap', 1)
    ok = reach_order(p)
    if ok:
        t = wrong_order(p)
        check('סד״פ: הודעה על סדר הסד״פ', 'הזיהוי בא לפני סיום הטיפול' in t)
    else:
        check('סד״פ: הגיע למסך סדר', False, 'לא נמצא מסך סדר בפרק 1')

    c.close(); b.close()

print(f"\n{'כל הבדיקות עברו' if not fail else 'כשלים: ' + ', '.join(fail)}")
sys.exit(1 if fail else 0)
