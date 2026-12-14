#!/usr/bin/python3
"""סקירת מודאלים — מובייל ודסקטופ.

פותח כל מודאל/תפריט שיש במערכת ובודק: שהוא קיים, בתוך המסך, עם כפתור
סגירה, ו-ESC סוגר אותו. גם בודק שאין גלישה אופקית בכל מסך.
"""
import sys

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
VIEWPORTS = [('mobile', {'width': 390, 'height': 844}, True), ('desktop', {'width': 1440, 'height': 900}, False)]
PAGES = ['/dashboard', '/my-trainings', '/soldiers', '/reports', '/lectures', '/users', '/password-requests', '/notifications']
fail = []


def check(name, ok, detail=''):
    print(f"  {'✓' if ok else '✗'} {name} {detail}")
    if not ok:
        fail.append(name)


def in_view(box, vp):
    if not box:
        return False
    tol = 2
    return (box['x'] >= -tol and box['y'] >= -tol
            and box['x'] + box['width'] <= vp['width'] + tol
            and box['y'] + box['height'] <= vp['height'] + tol)


def audit_modal(p, vp, label):
    dlg = p.locator('[role=dialog]').first
    if not dlg.count():
        check(f'{label}: נפתח', False, 'אין [role=dialog]')
        return
    dlg.wait_for(state='visible', timeout=5000)
    # מודדים את כרטיס התוכן, לא את שכבת הרקע שמכסה את כל המסך
    box = p.evaluate("""() => {
      const d = document.querySelector('[role=dialog]');
      if (!d) return null;
      const cards = [...d.querySelectorAll('div')].filter((el) => {
        const s = getComputedStyle(el);
        const bg = s.backgroundColor;
        return bg.startsWith('rgb(') && !bg.includes('rgba(0, 0, 0') && el.getBoundingClientRect().height > 120;
      });
      const el = cards.sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height)[0];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    }""")
    check(f'{label}: כרטיס בתוך המסך', in_view(box, vp), box and f"y={round(box['y'])} h={round(box['height'])}")
    if vp['width'] > 900 and box:
        check(f'{label}: מתחת להדר', box['y'] >= 70, round(box['y']))
    close = p.locator('[role=dialog] button[aria-label*="סגיר"], [role=dialog] button[aria-label*="סגור"]')
    check(f'{label}: כפתור סגירה', close.count() > 0)
    p.keyboard.press('Escape')
    p.wait_for_timeout(600)
    check(f'{label}: ESC סוגר', p.locator('[role=dialog]').count() == 0)


def run(browser, name, vp, mobile):
    ctx = browser.new_context(viewport=vp, is_mobile=mobile, device_scale_factor=2 if mobile else 1)
    ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for('1977107'), 'url': APP}])
    p = ctx.new_page()
    errs = []
    p.on('pageerror', lambda e: errs.append(str(e)[:80]))
    print(f'\n=== {name} ===')

    for path in PAGES:
        p.goto(APP + path, wait_until='commit')
        p.wait_for_timeout(5000)
        over = p.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        check(f'{path}: בלי גלישה אופקית', (over or 0) <= 2, over)

    # 1. סיכום אימון מכרטיס
    p.goto(APP + '/my-trainings', wait_until='commit'); p.wait_for_timeout(6000)
    card = p.locator('div[data-request-id]').first
    card.click(); p.wait_for_timeout(1800)
    audit_modal(p, vp, 'סיכום אימון')

    # 2. עריכה (אשף)
    edit = p.get_by_role('button', name='עריכה')
    if edit.count():
        edit.first.click(); p.wait_for_timeout(1800)
        audit_modal(p, vp, 'עריכת אימון')

    # 3. אישור ושיבוץ
    p.get_by_role('tab', name='ממתינים').first.click(); p.wait_for_timeout(1500)
    ap = p.get_by_role('button', name='אישור ושיבוץ')
    if ap.count():
        ap.first.click(); p.wait_for_timeout(1800)
        audit_modal(p, vp, 'אישור ושיבוץ')

    # 4. כרטיס חייל
    p.goto(APP + '/soldiers', wait_until='commit'); p.wait_for_timeout(6000)
    sq = p.locator('div[class*=aspect-square]')
    if sq.count():
        sq.first.click(); p.wait_for_timeout(1800)
        audit_modal(p, vp, 'פרטי חייל')

    # 5. איפוס סיסמה
    p.goto(APP + '/password-requests', wait_until='commit'); p.wait_for_timeout(6000)
    row = p.locator('div[role=button], button').filter(has_text='קוד')
    if row.count():
        row.first.click(); p.wait_for_timeout(1800)
        audit_modal(p, vp, 'בקשת איפוס')

    # 6. לומדה בבנייה
    p.goto(APP + '/lectures', wait_until='commit'); p.wait_for_timeout(6000)
    bld = p.get_by_text('בבנייה', exact=False).first
    if bld.count():
        card = bld.locator('xpath=ancestor-or-self::*[@role="button"][1]')
        if not card.count():
            card = bld.locator('xpath=ancestor-or-self::button[1]')
        (card.first if card.count() else bld).click()
        p.wait_for_timeout(1600)
        audit_modal(p, vp, 'לומדה בבנייה')

    check('בלי שגיאות JS', len(errs) == 0, errs[:1])
    ctx.close()


def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for name, vp, mobile in VIEWPORTS:
            run(b, name, vp, mobile)
        b.close()
    print(f"\n{'הכל תקין' if not fail else 'כשלים: ' + ' | '.join(fail)}")
    sys.exit(1 if fail else 0)


if __name__ == '__main__':
    main()
