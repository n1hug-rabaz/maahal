#!/usr/bin/python3
"""לומדת נוהל קרב — פרק 1 (הכנה). המבחן ייבנה אחרי כל הפרקים."""
import json
import sys
import urllib.request

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for, BASE, SERVICE  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE}

U2 = ['נקודת איסוף פלוגתית', 'תאג״ד — תחנת איסוף גדודית', 'העברת האחריות לכוח המקבל', 'סדר, תיאום וציוד']
U3 = ['מנספח הרבנות החטיבתי', 'חלק אינטגרלי מפקודת הגדוד', 'למ״פ בשטח', 'שלושה חלקים: חללים', 'לרב החטיבה']
U4 = ['חסר חייל אחד', 'בפלגות האספקה', 'אירוע חלל מורכב', 'בפיזור ליותר משני חלקים',
      'מזמין או מתייעץ', 'להפעיל את תורת הלחימה', 'כוחות הרפואה או הפת״ן', 'התערבות של כוח טנ״א']

U5 = ['אבטחת הזירה, תמונה מלאה', 'מונע גישה מגורמים', 'לוודא את שיתוף הפעולה', 'להשתמש ברבנות הצק״ג']

U6 = ['את עבודת הרבנות השוטפת', 'מה הוא צריך מהגדוד']
U7 = ['לדעת לפני מי מציגים', 'כי זה קובע מה להסביר', 'ככל שנהיה מקצועיים יותר', 'בלי זיהוי אין אפשרות', 'לסגור את מעגל האבל']
U8 = ['מג״ד ומעלה, בהחלטה אג״מית', 'כי היא הופכת לאחריותנו', 'קצין ס״פ — סילוק פצצות', 'לא — נדרש אישור ס״פ',
      'מבצעות את עבודתן בגופה', 'עיטוף, שימור ופינוי']

EXAM = ['ההכנה לפעולה ביום הפקודה', 'היכרות שמאפשרת לפעול', 'למענה לחיילים ולקביעת מות פצוע',
        'התאמת המענה ליחידות המשנה', 'פינוי מוסק ועיכוב', 'חזבאללה', 'נקודת איסוף פלוגתית',
        'כוחות הרפואה או הפת״ן', 'מנספח הרבנות החטיבתי', 'חללים, סריקה ודגשים',
        'רב החטיבה, מ״פ פלס״ם ומג״ד', 'עשרה', 'הזמנת צוות יס״ר', 'כוחות שמורשים לטפל בו',
        'לפעול לפי תורת הלחימה', 'רבנות הצק״ג ככוח מענה', 'שמירה על זירה סטרילית',
        'מקצועיות שמספקת תשובות', 'מג״ד ומעלה', 'אישור ס״פ לאי־מציאות תחמושת']

CHAIN = ['נקודת נפילה', 'נאפ״ל', 'תאג״ד', 'תא״ח פלה״ק', 'גב״ל', 'תא״ח מרחבי', 'מרכז הצבי']

U1 = ['הכנת מחלקת הרבנות', 'כדי שתכיר את היחידה', 'שאר בעלי התפקידים', 'סד״פ טיפול בחלל',
      'כי הצורך יכול להיווצר', 'למענה לחיילים מאושפזים', 'הורדת הפקודות וגיבוש', 'העמקה בתכניות המשנה',
      'שכנים — ציוד וסיוע', 'התיאום ייבנה', 'כי פינוי רכוב מתקשה', 'פינוי החללים מתעכב',
      'לחזבאללה גם יכולות ארטילריות', 'צבא סדיר עם חיל אוויר']

# ── אין רמז אורך: התשובה הנכונה לא יכולה להיות הארוכה בכל השאלות ──
import re as _re
import glob as _glob
_quiz = []
for _f in _glob.glob('/home/david/maal/lib/learning/nohal-krav*.ts'):
    _src = open(_f, encoding='utf-8').read()
    _quiz += _re.findall(r"body: '([^']+)',\s*choices: \[\n(.*?)\n\s*\]", _src, _re.S)
_flags = []
for _q, _ch in _quiz:
    _opts = _re.findall(r"\{ text: '([^']+)', correct: (true|false)", _ch)
    _lens = [len(t) for t, _ in _opts]
    _ci = [j for j, (_, c) in enumerate(_opts) if c == 'true'][0]
    _flags.append(_lens[_ci] == max(_lens))
_ratio = sum(_flags) / len(_flags)
_run = _best = 0
for _f in _flags:
    _run = _run + 1 if _f else 0
    _best = max(_best, _run)

fail = []


def check(name, ok, detail=''):
    print(f"  {'✓' if ok else '✗'} {name} {detail}")
    if not ok:
        fail.append(name)


def cleanup(uid):
    for t in ('exam_attempts', 'learning_progress', 'learning_enrollments', 'learning_feedback'):
        urllib.request.urlopen(urllib.request.Request(
            BASE + f'/rest/v1/{t}?user_id=eq.{uid}&module_key=eq.nohal-krav', headers=H, method='DELETE'), timeout=30)


def pick(p, target):
    opts = p.locator('div.space-y-2 > button')
    for i in range(opts.count()):
        if target and target in opts.nth(i).inner_text():
            opts.nth(i).click()
            return
    opts.first.click()


def do_order(p):
    retry = p.get_by_role('button', name='נסה שוב')
    if retry.count() and retry.first.is_visible():
        retry.first.click(); p.wait_for_timeout(300)
    steps = p.locator('div.space-y-2 > button')
    for want in CHAIN:
        for i in range(steps.count()):
            if want in steps.nth(i).inner_text():
                steps.nth(i).click(); p.wait_for_timeout(120)
                break
    btn = p.get_by_role('button', name='בדוק סדר')
    if btn.is_disabled():
        return False
    btn.click(); p.wait_for_timeout(700)
    return 'מדויק' in p.locator('body').inner_text()


def run_chapter(p, answers, ordered=False):
    n = 0
    for _ in range(60):
        if p.get_by_role('button', name='בדוק סדר').count():
            if not do_order(p):
                print('    · תרגיל הסדר לא אושר — עוצר')
                break
            p.get_by_role('button', name='המשך', exact=True).click(); p.wait_for_timeout(600)
            continue
        done = p.get_by_role('button', name='סיום הפרק')
        if done.count() and done.first.is_enabled():
            done.first.click(); p.wait_for_timeout(1500); break
        if p.locator('div.space-y-2 > button').count():
            pick(p, answers[n] if n < len(answers) else '')
            p.wait_for_timeout(300)
            n += 1
            sub = p.get_by_role('button', name='הגש מבחן')
            if sub.count() and sub.is_enabled():
                sub.click(); p.wait_for_timeout(2500); break
            done = p.get_by_role('button', name='סיום הפרק')
            if done.count():
                done.click(); p.wait_for_timeout(1500); break
            p.get_by_role('button', name='המשך', exact=True).click(); p.wait_for_timeout(400)
            continue
        nxt = p.get_by_role('button', name='המשך', exact=True)
        if not nxt.count():
            break
        nxt.first.click(); p.wait_for_timeout(400)
    return n


def main():
    uid = json.loads(urllib.request.urlopen(urllib.request.Request(
        BASE + '/rest/v1/users?select=id&personal_id=eq.9000011', headers=H), timeout=30).read())[0]['id']
    cleanup(uid)

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
        ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for('9000011'), 'url': APP}])
        p = ctx.new_page()
        p.goto(APP + '/lectures/nohal-krav', wait_until='commit'); p.wait_for_timeout(5000)

        cards = p.locator('button').filter(has_text='דק׳')
        check('אין רמז אורך', _ratio <= 0.4 and _best < 3, f'{round(100*_ratio)}% · רצף {_best}')
        check('תשעה פרקים', cards.count() == 9, cards.count())

        p.locator('button').filter(has_text='דק׳').first.click(); p.wait_for_timeout(1200)
        run_chapter(p, U1)
        p.wait_for_timeout(900)

        t = p.locator('body').inner_text()
        check('חזר לרשימה אחרי פרק 1', 'שרשרת הפינוי' in t, t[:60].replace('\n', ' '))

        p.locator('button').filter(has_text='דק׳').nth(1).click(); p.wait_for_timeout(1400)
        run_chapter(p, U2)
        p.wait_for_timeout(900)

        t = p.locator('body').inner_text()
        check('חזר לרשימה אחרי פרק 2', 'חזרה ללומדות' in t, t[:60].replace('\n', ' '))

        for i, ans in [(2, U3), (3, U4), (4, U5), (5, U6), (6, U7), (7, U8)]:
            p.locator('button').filter(has_text='דק׳').nth(i).click(); p.wait_for_timeout(1400)
            run_chapter(p, ans)
            p.wait_for_timeout(900)
        check('חזר לרשימה אחרי פרק 8', 'חזרה ללומדות' in p.locator('body').inner_text())

        # ── המבחן המסכם ──
        p.locator('button').filter(has_text='דק׳').nth(8).click(); p.wait_for_timeout(1400)
        check('המבחן נפתח', 'מבחן מסכם — אפשר לשנות תשובה' in p.locator('body').inner_text())
        run_chapter(p, EXAM)
        p.wait_for_timeout(1500)
        t = p.locator('body').inner_text()
        check('מסך הציון', 'עברת' in t or 'ציון' in t, t[:50].replace('\n', ' '))
        ctx.close(); b.close()

    rows = json.loads(urllib.request.urlopen(urllib.request.Request(
        BASE + f'/rest/v1/exam_attempts?select=score,passed&user_id=eq.{uid}&module_key=eq.nohal-krav', headers=H), timeout=30).read())
    check('ציון נשמר', len(rows) == 1 and rows[0]['score'] == 100, rows)
    prog = json.loads(urllib.request.urlopen(urllib.request.Request(
        BASE + f'/rest/v1/learning_progress?select=unit_id&user_id=eq.{uid}&module_key=eq.nohal-krav', headers=H), timeout=30).read())
    check('תשעה פרקים נרשמו', len(prog) == 9, sorted(x['unit_id'] for x in prog))

    cleanup(uid)
    print(f"\n{'כל הבדיקות עברו' if not fail else 'כשלים: ' + ', '.join(fail)}")
    sys.exit(1 if fail else 0)


if __name__ == '__main__':
    main()
