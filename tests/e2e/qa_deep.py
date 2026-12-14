#!/usr/bin/python3
"""בדיקות עומק לזרימות קריטיות — ולידציה, חיפוש, דוחות, נגישות."""
import json
import sys

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for, BASE, SERVICE  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402
import urllib.request  # noqa: E402

APP = 'http://127.0.0.1:3111'
H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE}
F = []


def add(sev, title, where, detail=''):
    F.append({'severity': sev, 'title': title, 'where': where, 'detail': detail})
    print(f"  [{sev}] {title} — {where} {detail[:70]}")


def get(p):
    return json.loads(urllib.request.urlopen(
        urllib.request.Request(BASE + '/rest/v1/' + p, headers=H), timeout=40).read())


def ctx_for(b, pid):
    c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
    c.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(pid), 'url': APP}])
    return c


def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch()

        # ── A. ולידציה בחלון אישור ─────────────────────────────
        c = ctx_for(b, '1977107'); p = c.new_page()
        p.goto(APP + '/my-trainings', wait_until='commit'); p.wait_for_timeout(7000)
        p.get_by_role('tab', name='פתוחים').first.click(); p.wait_for_timeout(1200)
        p.get_by_role('button', name='אישור ושיבוץ').first.click(); p.wait_for_timeout(1500)
        # הכפתור בחלון חסום עד שנבחר קצין ומוביל — זה השער עצמו, לא באג
        submit = p.get_by_role('button', name='אישור ושיבוץ').last
        p.wait_for_timeout(800)
        if not submit.is_disabled():
            submit.click()
            p.wait_for_timeout(1200)
            t = p.locator('body').inner_text()
            if not any(k in t for k in ('יש לבחור', 'חובה', 'שגיאה')):
                add('high', 'אישור בלי קצין לא מציג שגיאה', 'חלון אישור')
        p.keyboard.press('Escape'); p.wait_for_timeout(600)

        # ── B. כל שורה בכרטיס מוצגת פעם אחת ─────────────────────
        p.goto(APP + '/soldiers', wait_until='commit'); p.wait_for_timeout(6000)
        sq = p.locator('div[class*=aspect-square]')
        dup = False
        for i in range(min(sq.count(), 3)):
            sq.nth(i).click(); p.wait_for_timeout(1500)
            txt = p.locator('body').inner_text()
            labels = [l for l in txt.split('\n') if l.strip() in
                      ('שם מלא', 'קוד משתמש', 'תפקיד', 'דרגה', 'טלפון', 'מפקד ישיר')]
            if len(labels) != len(set(labels)):
                dup = True
                break
            p.keyboard.press('Escape'); p.wait_for_timeout(600)
        if dup:
            add('medium', 'שורה כפולה בכרטיס חייל', 'כרטיס חייל')

        # ── C. חיפוש משתמשים ────────────────────────────────────
        c2 = ctx_for(b, '2789584'); p2 = c2.new_page()
        p2.goto(APP + '/users', wait_until='commit'); p2.wait_for_timeout(7000)
        s = p2.get_by_label('חיפוש משתמשים')
        if not s.count():
            add('medium', 'אין שדה חיפוש בניהול משתמשים', 'ניהול משתמשים')
        else:
            # מחפשים שם שקיים ברשימה עצמה: מסך ניהול המשתמשים אינו מציג חיילים,
            # ולכן שם של חייל מחזיר ריק גם כשהחיפוש תקין.
            # שם של אדם מהצוות (לא תווית מערכת) — ומסננים לפיו
            people = get('users?select=full_name,role&role=in.(division_admin,admin)&limit=8')
            person = next((r['full_name'] for r in people if len(r['full_name'].split()) >= 2), '')
            list_rows = p2.locator('div.divide-y.divide-slate-200 > div')
            before_n = list_rows.count()
            if not person:
                add('medium', 'לא נמצא משתמש צוות לבדיקת החיפוש', 'ניהול משתמשים')
            else:
                word = person.split()[0]
                s.fill(word); p2.wait_for_timeout(1500)
                after_n = list_rows.count()
                body_after = p2.locator('body').inner_text()
                if after_n == 0 or after_n > before_n:
                    add('medium', 'חיפוש לא מחזיר תוצאות', 'ניהול משתמשים',
                        f'חיפוש "{word}": {before_n} → {after_n}')
                if 'מתוך' not in body_after:
                    add('low', 'מונה התוצאות לא מתעדכן בחיפוש', 'ניהול משתמשים')

        # ── D. דוחות — תוכן בכל לשונית ──────────────────────────
        p2.goto(APP + '/reports/response', wait_until='commit'); p2.wait_for_timeout(6000)
        t = p2.locator('body').inner_text()
        if len(t) < 300:
            add('medium', 'דוח זמני תגובה ריק', 'דוחות')
        p2.goto(APP + '/reports/zones', wait_until='commit'); p2.wait_for_timeout(6000)
        if len(p2.locator('body').inner_text()) < 300:
            add('medium', 'דוח גזרות ריק', 'דוחות')

        # ── E. נגישות: כפתורים בלי שם ───────────────────────────
        p2.goto(APP + '/dashboard', wait_until='commit'); p2.wait_for_timeout(6000)
        nameless = p2.evaluate(
            """() => [...document.querySelectorAll('button')]
                 .filter(b => !b.innerText.trim() && !b.getAttribute('aria-label') && !b.title).length""")
        if nameless:
            add('medium', f'{nameless} כפתורים בלי שם נגיש', 'דאשבורד')

        # ── F. קישורים שבורים ───────────────────────────────────
        hrefs = p2.evaluate("() => [...new Set([...document.querySelectorAll('a[href^=\"/\"]')].map(a=>a.getAttribute('href')))]")
        bad = []
        for h in hrefs[:20]:
            if h.startswith('/api') or '?' in h:
                continue
            r = p2.goto(APP + h, wait_until='commit')
            p2.wait_for_timeout(800)
            if r and r.status >= 400:
                bad.append((h, r.status))
        for h, code in bad:
            add('high', f'קישור שבור ({code}): {h}', 'דאשבורד')

        c.close(); c2.close(); b.close()

    with open('/tmp/qa_deep.json', 'w') as f:
        json.dump(F, f, ensure_ascii=False, indent=1)
    print(f'\nממצאים: {len(F)}')
    for f in F:
        print(f"  [{f['severity']}] {f['title']} — {f['where']}")
    return 1 if F else 0


if __name__ == '__main__':
    raise SystemExit(main())
