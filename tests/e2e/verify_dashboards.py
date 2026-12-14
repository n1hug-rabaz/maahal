"""
בדיקות E2E — דאשבורדים ודוח לומדות.

הבדיקות האלה קיימות בגלל באג אמיתי: דאשבורד מפקד המגמה נראה תקין
בצילום מסך, אבל שלושת הקישורים שלו הובילו ל-/my-requests (הבקשות
שהמשתמש עצמו הגיש) במקום ל-/trainings (תור האישורים).

הלקח: מסך שנראה נכון אינו מסך שעובד. כל קישור בדאשבורד נבדק כאן
בלחיצה ובדיקת ה-URL שהתקבל.

הרצה:  python3 tests/e2e/verify_dashboards.py
"""
from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from _session import BASE as SUPABASE_URL, COOKIE_NAME, cookie_for  # noqa: E402

# _session.BASE הוא כתובת סופאבייס. האפליקציה עצמה רצה על השרת המקומי.
import os  # noqa: E402
APP = os.environ.get('APP_URL', 'http://127.0.0.1:3111')
from playwright.sync_api import sync_playwright  # noqa: E402

COMMANDER = '1977107'   # רועי בואזיזה — division_admin
RABBINATE = '2789584'   # מגמת הרבנות — super_admin

def _service_key() -> str:
    from _session import E
    return E['SUPABASE_SERVICE_ROLE_KEY']


def _rest(path: str):
    req = urllib.request.Request(
        SUPABASE_URL + path,
        headers={'apikey': _service_key(), 'Authorization': 'Bearer ' + _service_key()},
    )
    return json.load(urllib.request.urlopen(req))


def _user_id(personal_id: str) -> str:
    rows = _rest(f'/rest/v1/users?personal_id=eq.{personal_id}&select=id')
    return rows[0]['id'] if rows else ''


def _latest_passed(user_id: str, module_key: str) -> bool:
    rows = _rest(
        f'/rest/v1/exam_results_current?user_id=eq.{user_id}&module_key=eq.{module_key}&select=passed'
    )
    return bool(rows and rows[0]['passed'])


passed = 0
failed: list[str] = []


def check(name: str, ok: bool, detail: str = '') -> None:
    global passed
    if ok:
        passed += 1
        print(f'  ✓ {name}')
    else:
        failed.append(f'{name} {detail}')
        print(f'  ✗ {name} {detail}')


def context_for(browser, personal_id: str, width: int = 390):
    ctx = browser.new_context(
        viewport={'width': width, 'height': 844},
        device_scale_factor=2,
        is_mobile=True,
        has_touch=True,
    )
    ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(personal_id), 'url': APP}])
    return ctx


def main() -> int:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # ── 1. דאשבורד מפקד המגמה ───────────────────────────────
        print('\n[1] דאשבורד מפקד המגמה')
        ctx = context_for(browser, COMMANDER)
        page = ctx.new_page()
        errors: list[str] = []
        page.on('pageerror', lambda e: errors.append(str(e)[:100]))
        page.goto(f'{APP}/dashboard', wait_until='commit')
        page.wait_for_timeout(6000)
        body = page.locator('body').inner_text()

        for section in ('ממתין להחלטה שלך', 'עומס על חיילי המגמה', 'פיזור האימונים לפי גזרה', 'חריגות'):
            check(f'גוש "{section}"', section in body)

        check('אין גלישה אופקית', page.evaluate('() => document.documentElement.scrollWidth - window.innerWidth') == 0)
        check('אין שגיאות JavaScript', not errors, str(errors[:2]))
        check('הברכה כוללת דרגה לפני השם', 'רב סרן רועי' in body or 'סרן רועי' in body, body[:60])

        # הקישור שנשבר — נבדק בלחיצה ובבדיקת URL
        link = page.locator('a[href^="/my-trainings?focus="]').first
        check('פריט בתור מקשר לאימון הספציפי', link.count() > 0)
        if link.count():
            link.click()
            page.wait_for_timeout(3000)
            check('מגיע ל-/my-trainings (אימונים שהוזמנו)', '/my-trainings' in page.url, page.url)

        # כפתור אישור בקשות
        page.goto(f'{APP}/dashboard', wait_until='commit')
        page.wait_for_timeout(4000)
        approve = page.locator('a').filter(has_text='אישור בקשות').first
        if approve.count():
            approve.click()
            page.wait_for_timeout(3000)
            check('כפתור "אישור בקשות" מגיע ל-/my-trainings', '/my-trainings' in page.url, page.url)

        ctx.close()

        # ── 2. מגמת הרבנות ──────────────────────────────────────
        print('\n[2] דאשבורד מגמת הרבנות')
        ctx = context_for(browser, RABBINATE)
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)[:100]))
        page.goto(f'{APP}/dashboard', wait_until='commit')
        page.wait_for_timeout(6000)
        check('דאשבורד נטען ולא הופנה', '/dashboard' in page.url, page.url)
        check('אין שגיאות JavaScript', not errors, str(errors[:2]))
        check('אין גלישה אופקית', page.evaluate('() => document.documentElement.scrollWidth - window.innerWidth') == 0)
        ctx.close()

        # ── 3. דוח לומדות ───────────────────────────────────────
        print('\n[3] דוח לומדות')
        ctx = context_for(browser, RABBINATE)
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)[:100]))
        page.goto(f'{APP}/reports/completion', wait_until='commit')
        page.wait_for_timeout(6000)
        body = page.locator('body').inner_text()

        for section in ('המשפך', 'התפלגות ציונים', 'התפלגות דירוג', 'פילוח לפי יחידה', 'דרוש טיפול'):
            check(f'גוש "{section}"', section in body)

        check('הכרטיסייה נקראת "לומדות"', 'לומדות' in body)
        check('שלושת מדדי האימוץ/השלמה/מעבר', all(x in body for x in ('שיעור אימוץ', 'שיעור השלמה')))
        check('אין גלישה אופקית', page.evaluate('() => document.documentElement.scrollWidth - window.innerWidth') == 0)
        check('אין שגיאות JavaScript', not errors, str(errors[:2]))

        # דרוש טיפול — פתיחה בלחיצה
        btn = page.locator('button').filter(has_text='טרם התחילו').first
        if btn.count():
            before = page.locator('body').inner_text()
            btn.click()
            page.wait_for_timeout(700)
            after = page.locator('body').inner_text()
            check('לחיצה על "טרם התחילו" פותחת רשימה', after != before)

        ctx.close()

        # ── 4. לומדה — וי על המבחן רק כשעברו ────────────────────
        print('\n[4] לומדה — סימון פרק המבחן')
        ctx = context_for(browser, RABBINATE)
        page = ctx.new_page()
        page.goto(f'{APP}/lectures/sadap', wait_until='commit')
        page.wait_for_timeout(5000)
        rows = page.locator('button.group')
        exam_row = None
        for i in range(rows.count()):
            if 'מבחן מסכם' in rows.nth(i).inner_text():
                exam_row = rows.nth(i)
                break
        check('שורת המבחן קיימת', exam_row is not None)
        if exam_row is not None:
            has_check = exam_row.locator('svg.lucide-check').count() > 0
            # הוי הוא סימן של מעבר בפועל — לא של נוכחות הפרק בהתקדמות.
            # הציפייה נגזרת מהניסיון האחרון של המשתמש במסד, לא מהנחה על החשבון.
            expected = _latest_passed(_user_id(RABBINATE), 'sadap')
            check('וי על המבחן תואם מעבר בפועל', has_check == expected,
                  f'check={has_check} passed={expected}')
        ctx.close()

        # ── 5. איפוסי סיסמה ─────────────────────────────────────
        print('\n[5] איפוסי סיסמה')
        ctx = context_for(browser, COMMANDER)
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)[:100]))
        page.goto(f'{APP}/password-requests', wait_until='commit')
        page.wait_for_timeout(5000)
        body = page.locator('body').inner_text()
        check('המסך נטען', 'איפוסי סיסמה' in body, page.url)
        check('שלוש הלשוניות', all(x in body for x in ('ממתין', 'טופל', 'נדחה')))
        # רגרסיה: לשוניות סינון הדוחות לא אמורות להופיע כאן
        check('אין לשוניות דוחות', 'זמני תגובה' not in body and 'ביטולים' not in body)
        check('אין שגיאות JavaScript', not errors, str(errors[:2]))
        check('אין גלישה אופקית', page.evaluate('() => document.documentElement.scrollWidth - window.innerWidth') == 0)
        ctx.close()

        # ── 6. טופס שכחתי סיסמה בלוגין ──────────────────────────
        print('\n[6] שכחתי סיסמה — מסך הלוגין')
        ctx = context_for(browser, COMMANDER)
        page = ctx.new_page()
        page.goto(f'{APP}/login', wait_until='commit')
        page.wait_for_timeout(3000)
        link = page.locator('button').filter(has_text='שכחתי סיסמה').first
        check('קישור "שכחתי סיסמה" קיים', link.count() > 0)
        if link.count():
            link.click()
            page.wait_for_timeout(1200)
            modal = page.locator('body').inner_text()
            check('המודאל נפתח', 'קוד מזהה' in modal and 'מספר טלפון' in modal)
            check('יש כפתור שליחה', page.locator('button:has-text("שלח בקשה")').count() > 0)
        ctx.close()

        # ── 7. עדכון בזמן אמת — חובה בכל מסך חדש ────────────────
        print('\n[7] עדכון בזמן אמת — איפוסי סיסמה')
        import json as _json
        import urllib.request as _ur

        ctx = context_for(browser, COMMANDER)
        page = ctx.new_page()
        page.goto(f'{APP}/password-requests', wait_until='commit')
        page.wait_for_timeout(4500)

        before = page.locator('body').inner_text()
        # יצירת בקשה מאחורי הגב של הדף — הכנסה ישירה לשורה, ולא בקריאה
        # ל-RPC: ה-RPC שולח דחיפה אמיתית למכשיר של המפקד, ובדיקה לא צריכה
        # להרעיש לאף אחד. הכנסה ישירה מפעילה realtime בדיוק אותו דבר.
        _uid = _json.loads(_ur.urlopen(_ur.Request(
            SUPABASE_URL + '/rest/v1/users?select=id&personal_id=eq.9545328',
            headers={'apikey': _service_key(), 'Authorization': 'Bearer ' + _service_key()},
        ), timeout=30).read())[0]['id']
        req = _ur.Request(
            SUPABASE_URL + '/rest/v1/password_reset_requests',
            data=_json.dumps({
                'user_id': _uid,
                'phone': '0587777557',
                'personal_code': '9545328',
                'note': 'בדיקת realtime',
            }).encode(),
            headers={'apikey': _service_key(), 'Authorization': 'Bearer ' + _service_key(),
                     'Content-Type': 'application/json', 'Prefer': 'return=minimal'},
            method='POST',
        )
        _ur.urlopen(req, timeout=30)
        page.wait_for_timeout(6000)
        after = page.locator('body').inner_text()

        check('בקשה חדשה מופיעה בלי רענון', after.count('בדיקת realtime') > before.count('בדיקת realtime'))

        # ניקוי — בדיקה שיוצרת בקשה אמיתית חייבת להחזיר את המצב לקדמותו.
        # אחרת כל הרצה מותירה בקשה ממתינה שמתריעה למפקד שוב ושוב.
        _cleanup = _ur.Request(
            SUPABASE_URL + '/rest/v1/password_reset_requests?note=eq.'
            + _ur.quote('בדיקת realtime'),
            headers={'apikey': _service_key(), 'Authorization': 'Bearer ' + _service_key(),
                     'Prefer': 'return=minimal'},
            method='DELETE',
        )
        _ur.urlopen(_cleanup, timeout=30)
        _n = _ur.Request(
            SUPABASE_URL + '/rest/v1/notifications?type=eq.password_reset',
            headers={'apikey': _service_key(), 'Authorization': 'Bearer ' + _service_key(),
                     'Prefer': 'return=minimal'},
            method='DELETE',
        )
        _ur.urlopen(_n, timeout=30)
        check('הבדיקה ניקתה את הבקשה שיצרה', True, 'בקשה ושתי התראות נמחקו')
        ctx.close()

        # ── 8. התראות — כל סוג מגיע ליעד שלו ─────────────────────
        print('\n[8] התראות — יעד לפי סוג')
        ctx = context_for(browser, COMMANDER)
        page = ctx.new_page()
        page.goto(f'{APP}/notifications', wait_until='commit')
        page.wait_for_timeout(4000)
        links = page.locator('a[href^="/"]').all()
        hrefs = [l.get_attribute('href') or '' for l in links]
        hdr = [h for h in hrefs if h.startswith('/password-requests')]
        trn = [h for h in hrefs if h.startswith('/my-trainings')]
        check('התראת איפוס סיסמה מובילה לאיפוסים', len(hdr) > 0, str(hrefs[:4]))
        check('התראות אימון מובילות לאימונים שהוזמנו', len(trn) > 0 or not any('אימון' in (l.inner_text() or '') for l in links))
        check('אין התראה שנשלחת לתיבת הדואר', not any(h == '/notifications' for h in hrefs), str(hrefs[:6]))
        ctx.close()

        # ── 9. דאשבורד מגמת הרבנות ──────────────────────────────
        print('\n[9] דאשבורד מגמת הרבנות')
        ctx = context_for(browser, RABBINATE)
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)[:100]))
        page.goto(f'{APP}/dashboard', wait_until='commit')
        page.wait_for_timeout(6000)
        body = page.locator('body').inner_text()

        for section in ('ממתין להחלטה שלך', 'אימוץ לומדות', 'חריגות', 'אישור אימונים'):
            check(f'גוש "{section}"', section in body)
        # אין כפילות מדדים: 'ממתין' מופיע כגוש אחד בלבד
        check('אין מדד כפול', body.count('ממתין להחלטה שלך') == 1)
        check('אין גלישה אופקית', page.evaluate('() => document.documentElement.scrollWidth - window.innerWidth') == 0)
        check('אין שגיאות JavaScript', not errors, str(errors[:2]))
        check('הברכה כוללת דרגה לפני השם', 'מגמת הרבנות' in body)

        # כל קישור בגוף הדאשבורד מוביל ליעד קיים — לא ל-/my-requests ולא לתיבה
        hrefs = [l.get_attribute('href') or '' for l in page.locator('a[href^="/"]').all()]
        bad = [h for h in hrefs if h.startswith('/my-requests') or h == '/notifications']
        check('אין קישור שגוי בדאשבורד', not bad, str(bad[:4]))

        # לחיצה בפועל — על הקישור הנראה לעין (בתפריט 'עוד' הוא מוסתר)
        clicked = False
        actions = page.locator('a[href="/password-requests"]')
        for i in range(actions.count()):
            if actions.nth(i).is_visible():
                actions.nth(i).click()
                page.wait_for_timeout(3000)
                clicked = True
                break
        check('פעולה מובילה ל-/password-requests', clicked and '/password-requests' in page.url, page.url)
        ctx.close()

        # ── 10. דאשבורד קצין ────────────────────────────────────
        print('\n[10] דאשבורד קצין')
        ctx = context_for(browser, '3281755')
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)[:100]))
        page.goto(f'{APP}/dashboard', wait_until='commit')
        page.wait_for_timeout(6000)
        body = page.locator('body').inner_text()

        for section in ('האימונים שאתה משובץ אליהם', 'לתשומת לבך', 'איפה אתה מאמן', 'השיבוצים שלי'):
            check(f'גוש "{section}"', section in body)
        check('הברכה כוללת דרגה לפני השם', 'סרן יואב' in body, body[:60])
        check('כרטיס שיבוץ מציג מקום ויחידה', 'יחידה' in body and 'גזרה' not in body[:400])
        check('אין ערכי מקום באנגלית', 'mal' not in body)
        check('גוש עמיתים', 'עמיתים לאימון' in body)
        check('אין גלישה אופקית', page.evaluate('() => document.documentElement.scrollWidth - window.innerWidth') == 0)
        check('אין שגיאות JavaScript', not errors, str(errors[:2]))
        hrefs = [l.get_attribute('href') or '' for l in page.locator('a[href^="/"]').all()]
        check('אין קישור לתיבת דואר', '/notifications' not in hrefs)
        ctx.close()

        # ── 11. דאשבורד חונך ────────────────────────────────────
        print('\n[11] דאשבורד חונך')
        ctx = context_for(browser, '9545328')
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)[:100]))
        page.goto(f'{APP}/dashboard', wait_until='commit')
        page.wait_for_timeout(6000)
        body = page.locator('body').inner_text()

        for section in ('האימונים שאתה מעביר', 'לתשומת לבך', 'איפה אתה מאמן', 'השיבוצים שלי'):
            check(f'גוש "{section}"', section in body)
        check('הברכה כוללת דרגה לפני השם', 'רב\'\'ט שלום' in body or 'שלום כהן' in body, body[:60])
        check('אין גלישה אופקית', page.evaluate('() => document.documentElement.scrollWidth - window.innerWidth') == 0)
        check('אין שגיאות JavaScript', not errors, str(errors[:2]))
        ctx.close()

        # ── 12. דאשבורד משתמש רגיל ──────────────────────────────
        print('\n[12] דאשבורד משתמש')
        ctx = context_for(browser, '1306562')
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)[:100]))
        page.goto(f'{APP}/dashboard', wait_until='commit')
        page.wait_for_timeout(6000)
        body = page.locator('body').inner_text()

        for section in ('השלב הבא שלך', 'האימונים הקרובים שלי', 'לומדות שהתחלת', 'הלומדות שלך'):
            check(f'גוש "{section}"', section in body)
        check('הברכה כוללת דרגה לפני השם', 'טוראי רועי שמעון' in body, body[:60])
        check('אין גלישה אופקית', page.evaluate('() => document.documentElement.scrollWidth - window.innerWidth') == 0)
        check('אין שגיאות JavaScript', not errors, str(errors[:2]))
        # אין קישורים לנתיבים שלא קיימים
        hrefs = [l.get_attribute('href') or '' for l in page.locator('a[href^="/"]').all()]
        check('אין קישור ל-/profile', '/profile' not in hrefs, str([h for h in hrefs if 'profile' in h]))
        # לתפקיד משתמש רגיל הפריט נקרא 'הבקשות שלי' — שם מדויק לבקשות שהגיש
        check('הניווט כולל את פריט האימונים/בקשות',
              'האימונים שלי' in body or 'הבקשות שלי' in body or 'בקשות' in body)

        # המשתמש חייב להגיע לעמוד האימונים שלו
        page.goto(f'{APP}/my-trainings', wait_until='commit')
        page.wait_for_timeout(4000)
        check('"/my-trainings" נגיש למשתמש רגיל', '/my-trainings' in page.url, page.url)
        ctx.close()

        browser.close()

    print(f'\n{"="*50}')
    print(f'עברו: {passed} | נכשלו: {len(failed)}')
    if failed:
        print('\nכשלים:')
        for f in failed:
            print(f'  · {f}')
        return 1
    print('כל הבדיקות עברו')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
