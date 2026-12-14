#!/usr/bin/python3
"""סבב בדיקות זרימה — לוחץ, ממלא, פותח חלונות. קורא בלבד.

בודק את מה שהמשתמש עושה בפועל, לא רק שהדף נטען.
"""
import json
import sys

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for, BASE, SERVICE  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402
import urllib.request  # noqa: E402

APP = 'http://127.0.0.1:3111'
H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE}
findings = []


def add(sev, title, where, detail=''):
    findings.append({'severity': sev, 'title': title, 'where': where, 'detail': detail})
    print(f"  [{sev}] {title} — {where} {detail[:60]}")


def get(path):
    return json.loads(urllib.request.urlopen(
        urllib.request.Request(BASE + '/rest/v1/' + path, headers=H), timeout=40).read())


def ctx_for(browser, pid):
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
    ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(pid), 'url': APP}])
    return ctx


def main():
    db_all = len(get('training_requests?select=id'))
    db_pending = len(get('training_requests?status=eq.pending&select=id'))
    db_fb = len(get('training_feedback?select=id'))
    db_users = len(get('users?select=id'))

    with sync_playwright() as pw:
        b = pw.chromium.launch()

        # ── 1. אימונים שהוזמנו — ספירות ──────────────────────────
        ctx = ctx_for(b, '1977107'); p = ctx.new_page()
        p.goto(APP + '/my-trainings', wait_until='commit'); p.wait_for_timeout(7000)
        cards = p.locator('div[data-request-id]').count()
        if cards != db_all:
            add('high', 'מספר הכרטיסים לא תואם למסד', 'אימונים שהוזמנו', f'{cards} מול {db_all}')

        tab = p.get_by_role('tab', name='פתוחים')
        if not tab.count():
            add('high', "לשונית 'פתוחים' חסרה למפקד", 'אימונים שהוזמנו')
        else:
            tab.first.click(); p.wait_for_timeout(1500)
            pend = p.locator('div[data-request-id]').count()
            if pend != db_pending:
                add('high', "ספירת 'פתוחים' לא תואמת", 'אימונים שהוזמנו', f'{pend} מול {db_pending}')

        # ── 2. חלון אישור ────────────────────────────────────────
        btn = p.get_by_role('button', name='אישור ושיבוץ')
        if btn.count():
            btn.first.click(); p.wait_for_timeout(2000)
            t = p.locator('body').inner_text()
            if 'קצין אחד לאימון' not in t:
                add('high', 'חלון אישור לא נפתח', 'אימונים שהוזמנו')
            # המוביל מוצע רק אחרי שסומן חונך — זו ההתנהגות המכוונת, ולכן קודם מסמנים
            mentors = p.locator('input[type="checkbox"]')
            if mentors.count() > 0:
                mentors.first.check(); p.wait_for_timeout(400)
                radios = p.locator('input[name="lead"]').count()
                if radios < 1:
                    add('medium', 'בחירת מוביל חסרה', 'חלון אישור', f'{radios} אפשרויות')
            p.keyboard.press('Escape'); p.wait_for_timeout(800)
            if 'קצין אחד לאימון' in p.locator('body').inner_text():
                add('medium', 'ESC לא סוגר את חלון האישור', 'חלון אישור')
        else:
            add('high', "אין כפתור 'אישור ושיבוץ' למפקד", 'אימונים שהוזמנו')

        # ── 3. סיכום בקשה ────────────────────────────────────────
        p.goto(APP + '/my-trainings', wait_until='commit'); p.wait_for_timeout(6000)
        first = p.locator('div[data-request-id]').first
        if first.count():
            # סטטוס הכרטיס נקרא לפני הפתיחה: גוש השיבוץ קיים רק במאושרת
            card_txt = first.inner_text()
            is_pending = any(k in card_txt for k in ('בהמתנה', 'ממתינ', 'ממתינה'))
            first.click(); p.wait_for_timeout(2500)
            t = p.locator('body').inner_text()
            if 'סיכום בקשת אימון' not in t:
                add('high', 'לחיצה על כרטיס לא פותחת סיכום', 'אימונים שהוזמנו')
            if 'שובצו:' in t:
                add('low', "שורת 'שובצו:' חזרה לסיכום", 'סיכום בקשה')
            # גוש השיבוץ קיים רק לבקשה מאושרת — בכרטיס בהמתנה אין שיבוץ להציג
            if not is_pending and 'שיבוץ האימון' not in t:
                add('medium', 'חסר גוש שיבוץ האימון בסיכום', 'סיכום בקשה')
        ctx.close()

        # ── 4. קצין — ללא הרשאות אישור ───────────────────────────
        ctx = ctx_for(b, '3281755'); p = ctx.new_page()
        p.goto(APP + '/my-trainings', wait_until='commit'); p.wait_for_timeout(6000)
        if p.get_by_role('button', name='אישור ושיבוץ').count():
            add('critical', 'קצין רואה כפתור אישור אימון', 'אימונים שהוזמנו')
        if p.get_by_role('tab', name='פתוחים').count():
            add('medium', "קצין רואה לשונית 'פתוחים'", 'אימונים שהוזמנו')
        ctx.close()

        # ── 5. חיילים — כרטיס ────────────────────────────────────
        ctx = ctx_for(b, '1977107'); p = ctx.new_page()
        p.goto(APP + '/soldiers', wait_until='commit'); p.wait_for_timeout(7000)
        sq = p.locator('div[class*=aspect-square]')
        if sq.count() == 0:
            add('high', 'רשת החיילים ריקה', 'חיילים')
        else:
            # הכרטיס הראשון הוא מפקד המגמה, ולמפקד אין מד יעילות בהגדרה.
            gauge = False
            for i in range(min(sq.count(), 5)):
                sq.nth(i).click(); p.wait_for_timeout(1500)
                t = p.locator('body').inner_text()
                if 'תפקיד צבאי' in t:
                    add('low', "כפילות 'תפקיד צבאי' חזרה", 'כרטיס חייל')
                if 'מד יעילות' in t:
                    gauge = True
                p.keyboard.press('Escape'); p.wait_for_timeout(400)
            if not gauge:
                add('medium', 'מד יעילות חסר בכל כרטיסי החיילים', 'כרטיס חייל')
        ctx.close()

        # ── 6. ניהול משתמשים ────────────────────────────────────
        ctx = ctx_for(b, '2789584'); p = ctx.new_page()
        p.goto(APP + '/users', wait_until='commit'); p.wait_for_timeout(7000)
        t = p.locator('body').inner_text()
        if f'{db_users}' not in t:
            add('medium', 'סך המשתמשים לא מוצג נכון', 'ניהול משתמשים', f'מסד {db_users}')
        ctx.close()

        # ── 7. דוחות — התאמת מספרים ─────────────────────────────
        ctx = ctx_for(b, '1977107'); p = ctx.new_page()
        p.goto(APP + '/reports/feedback', wait_until='commit'); p.wait_for_timeout(7000)
        t = p.locator('body').inner_text()
        if 'אחוז מענה' not in t:
            add('medium', 'חסר מדד אחוז מענה', 'דוח משובים')
        if db_fb and str(db_fb) not in t:
            add('medium', 'מספר המשובים בדוח לא תואם', 'דוח משובים', f'מסד {db_fb}')

        # ── 8. התראות — קישור מוביל ליעד ────────────────────────
        p.goto(APP + '/notifications', wait_until='commit'); p.wait_for_timeout(5000)
        links = p.locator('a[href^="/"]')
        if links.count() == 0:
            add('low', 'אין התראות להצגה', 'התראות')
        else:
            href = links.first.get_attribute('href')
            if href and href.startswith('/notifications'):
                add('medium', 'התראה מובילה לתיבת הדואר במקום ליעד', 'התראות', href)

        # ── 9. לומדה ────────────────────────────────────────────
        p.goto(APP + '/lectures/sadap', wait_until='commit'); p.wait_for_timeout(5000)
        if p.get_by_role('button', name='מבחן מסכם').count() == 0:
            add('medium', 'כרטיס המבחן חסר בלומדה', 'לומדות')
        ctx.close()

        # ── 10. לוגין ושכחתי סיסמה ──────────────────────────────
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
        p = ctx.new_page()
        p.goto(APP + '/login', wait_until='commit'); p.wait_for_timeout(3000)
        btn = p.get_by_role('button', name='שכחתי סיסמה')
        if not btn.count():
            add('high', "אין כפתור 'שכחתי סיסמה' במסך הכניסה", 'לוגין')
        else:
            btn.first.click(); p.wait_for_timeout(1500)
            t = p.locator('body').inner_text()
            if 'קוד מזהה' not in t:
                add('medium', 'חלון שכחתי סיסמה לא נפתח', 'לוגין')
        ctx.close()

        b.close()

    with open('/tmp/qa_flows.json', 'w') as f:
        json.dump(findings, f, ensure_ascii=False, indent=1)
    print(f'\nממצאים: {len(findings)}')
    for f in findings:
        print(f"  [{f['severity']}] {f['title']} — {f['where']}")
    return 1 if findings else 0


if __name__ == '__main__':
    raise SystemExit(main())
