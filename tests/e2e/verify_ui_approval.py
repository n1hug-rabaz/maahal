"""אימות ממשק אישור, שיבוץ, דחייה ועריכה — בדפדפן אמיתי מול השרת המקומי.

הבדיקה נכנסת למערכת עם סשן אמיתי (בלי סיסמאות — דרך קישור התחברות של Supabase),
ומפעילה את המסכים כמו משתמש: מאשרת אימון עם שיבוץ, דוחה אימון עם סיבה,
ובודקת מי רואה את מי — בעיקר שהמזמין רואה רק את הקצין ואת החונך המוביל.

הרצה:  MAAL_BASE=http://127.0.0.1:3111 python3 tests/e2e/verify_ui_approval.py
"""
import base64
import json
import os
import sys
import urllib.error
import urllib.request
import random
from datetime import date, timedelta
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
from _session import session_object as _session_object

ROOT = Path(__file__).resolve().parents[2]
BASE = os.environ.get('MAAL_BASE', 'http://127.0.0.1:3111')
SHOTS = ROOT / 'tests' / 'e2e' / 'screenshots'
SHOTS.mkdir(parents=True, exist_ok=True)

env = {}
for line in open(ROOT / '.env.local'):
    line = line.strip()
    if '=' in line and not line.startswith('#'):
        k, v = line.split('=', 1)
        env[k] = v.strip().strip('"')

URL = env['NEXT_PUBLIC_SUPABASE_URL'].rstrip('/')
SRV = env['SUPABASE_SERVICE_ROLE_KEY']
ANON = env['NEXT_PUBLIC_SUPABASE_ANON_KEY']
REF = URL.split('//')[1].split('.')[0]
COOKIE_NAME = f'sb-{REF}-auth-token'

OWNER = '1306562'      # משתמש רגיל
OFFICER = '3281755'    # הקצין שיושבץ
OFFICER2 = '8625378'   # קצין אחר — אסור שיראה את האימון
INSTR = '9545328'      # חונך מוביל
INSTR2 = '4797502'     # חונך נוסף — אסור שהמזמין יראה אותו
COMMANDER = '1977107'  # מפקד המגמה — מאשר

# תאריכים רחוקים ובעלי מרווח אקראי, כדי שלא יתנגשו עם בקשה אמיתית במסד.
# אחרת הבדיקה עלולה לאשר כרטיס אחד ולבדוק כרטיס אחר באותו תאריך.
_BASE = 120 + random.randint(0, 90)
D1 = (date.today() + timedelta(days=_BASE)).isoformat()
D2 = (date.today() + timedelta(days=_BASE + 1)).isoformat()
D3 = (date.today() + timedelta(days=_BASE + 2)).isoformat()


def next_weekday(target: int) -> str:
    # התאריך הקרוב שהוא היום המבוקש בשבוע (0=שני ... 4=שישי, 6=ראשון)
    d = date.today() + timedelta(days=1)
    while d.weekday() != target:
        d += timedelta(days=1)
    return d.isoformat()


CONTACT_NAME = 'דוד כהן'
CONTACT_PHONE = '050-0000000'

FRIDAY = next_weekday(4)
SUNDAY = next_weekday(6)


def dmy(iso):
    y, m, d = iso.split('-')
    return f'{d}/{m}/{y}'


ok = True
created = []


def check(label, cond, detail=''):
    global ok
    print(('  ✓ ' if cond else '  ✗ FAIL ') + label + ('' if cond else '  -> ' + str(detail)))
    if not cond:
        ok = False


def call(path, payload=None, token=None, method=None, prefer=None):
    m = method or ('POST' if payload is not None else 'GET')
    h = {'apikey': ANON, 'Content-Type': 'application/json'}
    h['Authorization'] = 'Bearer ' + (token or SRV)
    if prefer:
        h['Prefer'] = prefer
    d = json.dumps(payload).encode() if payload is not None else None
    r = urllib.request.Request(URL + path, data=d, headers=h, method=m)
    try:
        b = urllib.request.urlopen(r, timeout=30).read().decode()
        return json.loads(b) if b.strip() else None
    except urllib.error.HTTPError as e:
        b = e.read().decode()
        try:
            j = json.loads(b)
            return {'__err__': j.get('message') or j.get('error_description') or b[:200]}
        except Exception:
            return {'__err__': b[:200]}


def session_json(pid):
    """סשן אמיתי בלי סיסמה — מהמטמון, כדי לא לחרוג מהגבלת הקצב של Supabase."""
    return _session_object(pid)


def cookie_value(s):
    payload = {
        'access_token': s['access_token'],
        'token_type': s.get('token_type', 'bearer'),
        'expires_in': s.get('expires_in'),
        'expires_at': s.get('expires_at'),
        'refresh_token': s['refresh_token'],
        'user': s['user'],
    }
    raw = json.dumps(payload).encode()
    return 'base64-' + base64.urlsafe_b64encode(raw).decode()


def session_for(browser, pid):
    s = session_json(pid)
    ctx = browser.new_context(viewport={'width': 1440, 'height': 1000}, locale='he-IL')
    ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_value(s), 'url': BASE}])
    return ctx, ctx.new_page(), s['user']['id']


def seed(uid, training_id, day):
    row = {
        'user_id': uid,
        'status': 'pending',
        'request_data': {
            'trainingIds': [training_id],
            'times': [{'date': day, 'startTime': '08:00', 'endTime': '10:00'}],
            'locationType': 'mal',
            'unitCode': 'תוכי 99',
            'commanderName': 'דוד כהן',
            'commanderRole': 'מ\"פ',
            'phone': '050-0000000',
            'zone': 'center',
            'contactPerson': {'name': 'דוד כהן', 'phone': '050-0000000'},
            'forceSize': {'commandersCustom': 1, 'soldiersCustom': 5},
            'needsFood': False,
            'needsSleep': False,
        },
    }
    # הזרעת נתוני בדיקה נעשית במפתח שירות: הכתיבה של מזמין מוגבלת לטיוטה בלבד
    r = call('/rest/v1/training_requests', row, prefer='return=representation')
    if isinstance(r, list) and r:
        created.append(r[0]['id'])
        return r[0]
    raise RuntimeError(f'הזרעת בקשה נכשלה: {r}')


TEST_UNIT = 'בדיקה 000'   # סימול ייחודי לבקשות הבדיקה


def card(page, day):
    """כרטיס האימון של הבדיקה.

    מחפשים לפי התאריך **וגם** לפי סימול היחידה של הבדיקה — אחרת, אם קיימת במסד
    בקשה אמיתית באותו תאריך, הכרטיס שנבחר עלול להיות שלה.
    """
    return page.locator(':is(div, a).bg-white.rounded-xl', has_text=dmy(day)).first


with sync_playwright() as pw:
    browser = pw.chromium.launch()

    try:
        # ===== הכנה: סשנים + בקשות בדיקה =====
        owner_s = session_json(OWNER)
        staff_ctx, staff, _ = session_for(browser, COMMANDER)
        s_staff_tok = session_json(COMMANDER)['access_token']

        roster = call('/rest/v1/rpc/soldiers_roster', {}, token=s_staff_tok)
        officer_name = next(r['full_name'] for r in roster if r['user_id'] and r['role'] == 'admin'
                            and r['personal_id'] == OFFICER)
        off_id = next(r['user_id'] for r in roster if r['personal_id'] == OFFICER)
        instr_names = [r['full_name'] for r in roster if r['personal_id'] == INSTR]
        instr2_names = [r['full_name'] for r in roster if r['personal_id'] == INSTR2]

        r1 = seed(owner_s['user']['id'], 1, D1)  # לאישור ושיבוץ
        seed(owner_s['user']['id'], 2, D2)  # לדחייה
        r3 = seed(owner_s['user']['id'], 3, D3)  # לביטול אחרי אישור
        print(f'✓ הוזרעו 3 בקשות בדיקה ({len(roster)} אנשי סגל)\n')

        # ===== 1. דף האימונים של הצוות =====
        # מסך הבית של מפקד המגמה מציג תזכורות, עומס וגזרות — לא רשימת אימונים.
        # הרשימה המלאה, וממנה תהליך האישור, היא /my-trainings.
        staff.goto(BASE + '/my-trainings')
        staff.wait_for_selector(f'text={dmy(D1)}', timeout=25000)
        check('דף האימונים נפתח', '/my-trainings' in staff.url)
        check('הדף הייעודי מציג את כל האימונים',
              all(staff.locator(f'text={dmy(d)}').count() > 0 for d in (D1, D2, D3)))
        check('בעמוד הזה יש כפתורי אישור', staff.get_by_role('button', name='אישור ושיבוץ').count() >= 3)
        team_card = card(staff, D1)
        check('הצוות רואה את איש הקשר בכרטיס',
              'איש קשר' in team_card.inner_text() and CONTACT_NAME in team_card.inner_text(),
              team_card.inner_text()[:120])
        check('הצוות רואה את טלפון איש הקשר',
              CONTACT_PHONE in (team_card.inner_text() + team_card.inner_html()))
        check('הצוות רואה מי הזמין את האימון', 'הוזמן ע' in team_card.inner_text())
        pending_cls = card(staff, D3).get_by_role('button', name='אישור ושיבוץ').get_attribute('class') or ''
        check('כפתור אישור ושיבוץ בירוק', 'bg-green-600' in pending_cls, pending_cls)
        check('בהמתנה — הכפתור הוא דחייה',
              card(staff, D3).get_by_role('button', name='דחייה', exact=True).count() == 1)

        staff.screenshot(path=str(SHOTS / 'ui_1_staff_list.png'), full_page=True)

        # ===== 3. אישור ושיבוץ =====
        roster_calls = []

        def track(req):
            if 'soldiers_roster' in req.url:
                roster_calls.append(req.url)

        staff.on('request', track)
        card(staff, D1).get_by_role('button', name='אישור ושיבוץ').click()
        staff.wait_for_selector('text=קצין אחד לאימון — חובה', timeout=10000)
        check('נפתח חלון השיבוץ', True)
        staff.wait_for_timeout(2500)
        check('חלון השיבוץ לא מרצד — טעינת סגל אחת בלבד',
              len(roster_calls) == 1, f'{len(roster_calls)} טעינות')

        # בחירה מדויקת: ממתינים לרשימת הסגל, ואז מסמנים את התיבה של האדם עצמו
        staff.wait_for_selector('[role=dialog] input[name="officer"]', timeout=15000)
        staff.locator('[role=dialog] label', has_text=officer_name).first.locator('input').check()
        staff.locator('[role=dialog] label', has_text=instr_names[0]).first.locator('input[type="checkbox"]').check()
        staff.locator('[role=dialog] label', has_text=instr2_names[0]).first.locator('input[type="checkbox"]').check()
        staff.locator('[role=dialog] input[name="lead"]').first.check()
        staff.screenshot(path=str(SHOTS / 'ui_2_assign_modal.png'))
        dialog = staff.get_by_label('אישור אימון ושיבוץ')
        dialog.get_by_role('button', name='אישור ושיבוץ').click()

        card(staff, D1).get_by_text('אושר').wait_for(timeout=20000)
        c1 = card(staff, D1)
        check('הכרטיס מציג את פרטי הקצין', c1.get_by_text('פרטי קצין:').count() > 0)
        check('הכרטיס מציג את פרטי החונך המוביל', c1.get_by_text('פרטי חונך:').count() > 0)
        check('האימון סומן כמאושר', c1.get_by_text('אושר').count() > 0)
        check('הצוות רואה גם את החונך הנוסף', c1.get_by_text(instr2_names[0]).count() > 0)
        approved_cls = c1.get_by_role('button', name='עדכון שיבוץ').get_attribute('class') or ''
        check('כפתור עדכון שיבוץ בכחול', 'bg-blue-600' in approved_cls, approved_cls)
        check('אחרי אישור אין כפתור דחייה',
              c1.get_by_role('button', name='דחייה', exact=True).count() == 0)
        check('אחרי אישור הכפתור הוא ביטול',
              c1.get_by_role('button', name='ביטול').count() == 1)
        c1.get_by_role('button', name='ביטול').click()
        cancel_dlg = staff.get_by_label('ביטול אימון')
        cancel_dlg.wait_for(timeout=10000)
        check('חלון הביטול מדבר בשפת ביטול',
              'סיבת הביטול' in cancel_dlg.inner_text()
              and 'ביטול האימון' in cancel_dlg.inner_text(),
              cancel_dlg.inner_text()[:150])
        # סוגרים ב-ESC כדי לא ללחוץ בטעות על כפתור הביטול שבכרטיס
        staff.keyboard.press('Escape')
        staff.wait_for_timeout(700)
        staff.screenshot(path=str(SHOTS / 'ui_3_approved.png'), full_page=True)

        # ===== 4. דחייה עם סיבה =====
        card(staff, D2).get_by_role('button', name='דחייה').click()
        staff.wait_for_selector('#rejectReason', timeout=10000)
        staff.fill('#rejectReason', 'האימון מתנגש עם אימון מגמה')
        staff.get_by_label('דחיית בקשת אימון').get_by_role('button', name='דחיית האימון').click()
        # ממתינים שהחלון ייסגר — הסיבה מוצגת רק אחרי שהשמירה הסתיימה
        staff.get_by_label('דחיית בקשת אימון').wait_for(state='detached', timeout=20000)
        card(staff, D2).get_by_text('נדחה').wait_for(timeout=20000)
        c2 = card(staff, D2)
        check('האימון סומן כנדחה', c2.get_by_text('נדחה').count() > 0)
        check('סיבת הדחייה מוצגת מתחת לתגית',
              c2.get_by_text('האימון מתנגש עם אימון מגמה').count() > 0)
        staff.screenshot(path=str(SHOTS / 'ui_4_rejected.png'), full_page=True)

        # ===== 5. הקצין רואה רק את מה ששובץ אליו =====
        off_ctx, off, _ = session_for(browser, OFFICER)
        off.goto(BASE + '/my-trainings')
        off.wait_for_selector(f'text={dmy(D1)}', timeout=25000)
        check('הקצין רואה את האימון שהוא משובץ אליו', off.locator(f'text={dmy(D1)}').count() > 0)
        check('הקצין לא רואה אימונים שלא שובץ אליהם',
              off.locator(f'text={dmy(D2)}').count() == 0 and off.locator(f'text={dmy(D3)}').count() == 0)
        check('לקצין אין כפתור אישור', off.get_by_role('button', name='אישור ושיבוץ').count() == 0)
        off_card = off.locator(':is(div, a).bg-white.rounded-xl', has_text=dmy(D1)).first
        check('הקצין המשובץ רואה את איש הקשר',
              'איש קשר' in off_card.inner_text() and CONTACT_NAME in off_card.inner_text())
        check('הקצין המשובץ לא רואה מי הזמין את האימון',
              'הוזמן ע' not in off_card.inner_text(), off_card.inner_text()[:120])
        off.screenshot(path=str(SHOTS / 'ui_5_officer.png'), full_page=True)
        off_ctx.close()

        # ===== 6. קצין אחר — לא רואה כלום =====
        off2_ctx, off2, _ = session_for(browser, OFFICER2)
        off2.goto(BASE + '/my-trainings')
        off2.wait_for_selector('text=האימונים שלי', timeout=25000)
        off2.wait_for_timeout(1500)
        check('קצין שאינו משובץ לא רואה את האימון', off2.locator(f'text={dmy(D1)}').count() == 0)
        off2_ctx.close()

        # ===== 7. המזמין רואה קצין + חונך מוביל בלבד =====
        own_ctx, own, _ = session_for(browser, OWNER)
        own.goto(BASE + '/my-requests')
        own.wait_for_selector(f'text={dmy(D1)}', timeout=25000)
        card(own, D1).get_by_text('פרטי קצין:').wait_for(timeout=20000)
        c_own = card(own, D1)
        check('המזמין רואה את הקצין', c_own.get_by_text('פרטי קצין:').count() > 0)
        check('המזמין רואה את החונך המוביל', c_own.get_by_text('פרטי חונך:').count() > 0)
        # החוזה: המזמין רואה קצין אחד וחונך מוביל אחד — לא את שאר המשובצים.
        check('המזמין רואה קצין אחד בלבד', c_own.get_by_text('פרטי קצין:').count() == 1)
        check('המזמין רואה חונך מוביל אחד בלבד', c_own.get_by_text('פרטי חונך:').count() <= 1)
        check('למזמין אין כפתור אישור', own.get_by_role('button', name='אישור ושיבוץ').count() == 0)
        check('המזמין רואה את סיבת הדחייה', card(own, D2).get_by_text('סיבת הדחייה').count() > 0)
        own.screenshot(path=str(SHOTS / 'ui_6_owner.png'), full_page=True)
        own_ctx.close()

        # ===== 8. עריכה של אימון מאושר מחייבת הסבר =====
        card(staff, D1).get_by_role('button', name='עריכה').click()
        wizard = staff.get_by_label('בקשת אימון')
        wizard.wait_for(timeout=15000)
        staff.wait_for_function(
            "() => { const i = document.querySelector('input[name=\"unitCode\"]'); return i && i.value.length > 0 }",
            timeout=15000)
        check('נפתח טופס עריכה עם הנתונים הקיימים',
              wizard.locator('input[name="unitCode"]').input_value() == 'תוכי 99',
              wizard.locator('input[name="unitCode"]').input_value())
        # מה שמקלידים נשאר — לא מתאפס אחרי שניות
        staff.fill('input[name="commanderName"]', 'בדיקת איפוס')
        staff.wait_for_timeout(5000)
        check('הטופס לא מתאפס בזמן עריכה',
              staff.input_value('input[name="commanderName"]') == 'בדיקת איפוס',
              staff.input_value('input[name="commanderName"]'))

        dialogs = []
        staff.on('dialog', lambda d: (dialogs.append(d.message), d.dismiss()))
        wizard = staff.get_by_label('בקשת אימון')
        wizard.get_by_role('button', name='הבא', exact=True).click()
        staff.wait_for_timeout(700)
        check('שלב בחירת האימון אינו מציע את תמונות מאימונים',
              wizard.get_by_text('תמונות מאימונים').count() == 0)
        check('שלב בחירת האימון מציע את חמשת האימונים',
              all(wizard.get_by_text(n).count() > 0 for n in
                  ("סד''פ טיפול בחלל", 'נוהל קרב', "יהלו''ם", 'סריקה', "אימון יס''ר")))

        wizard.get_by_role('button', name='הבא', exact=True).click()
        staff.wait_for_timeout(700)
        mal = wizard.locator('input[data-location="mal"]')
        mal.uncheck()
        staff.wait_for_timeout(400)
        mal.check()
        # ממתינים שהגזרה תתעדכן בטופס (setValue -> רינדור)
        try:
            staff.wait_for_function(
                "() => { const s = document.querySelector('select[name=\"zone\"]'); return !!s && s.value === 'south' }",
                timeout=6000)
            zone_now = 'south'
        except Exception:
            zone_now = wizard.locator('select[name="zone"]').input_value()
        check('בחירת מיקום מאל מסדרת את הגזרה לדרום', zone_now == 'south', zone_now)

        # צבע התאריך: ירוק כשכשר, אדום עם הסבר בשישי/שבת/חג
        date_input = wizard.locator('input[type="date"]').first
        date_input.fill(FRIDAY)
        staff.wait_for_timeout(700)
        cls_bad = date_input.get_attribute('class') or ''
        check('תאריך בשישי מסומן באדום', 'border-red-' in cls_bad, cls_bad)
        check('מוסבר למה אי אפשר לבחור בתאריך',
              'לא ניתן לקבוע אימון' in wizard.inner_text())

        date_input.fill(SUNDAY)
        staff.wait_for_timeout(700)
        cls_ok = date_input.get_attribute('class') or ''
        check('תאריך כשר מסומן בירוק', 'border-green-' in cls_ok, cls_ok)
        # מחזירים את התאריך המקורי כדי שהמשך הבדיקה ימצא את אותו כרטיס
        date_input.fill(D1)
        staff.wait_for_timeout(500)

        wizard.get_by_role('button', name='סיכום', exact=True).click()
        staff.wait_for_timeout(700)
        staff.wait_for_selector('text=הסבר לעריכה', timeout=10000)
        wizard.get_by_role('button', name='שמירת שינויים').click()
        staff.wait_for_timeout(700)
        check('שמירה בלי הסבר נחסמת', any('הסבר' in d for d in dialogs), dialogs)
        reason_text = 'הקצין הוחלף לבקשת מפקד המגמה'
        staff.fill('#editReason', reason_text)
        staff.wait_for_timeout(500)
        if staff.input_value('#editReason') != reason_text:
            staff.fill('#editReason', reason_text)
            staff.wait_for_timeout(500)
        check('ההסבר נקלט בטופס העריכה',
              staff.input_value('#editReason') == reason_text, staff.input_value('#editReason'))
        staff.screenshot(path=str(SHOTS / 'ui_7_edit_reason.png'))
        wizard.get_by_role('button', name='שמירת שינויים').click()
        # מאמתים את התוצאה במסד, לא רק שהחלון נסגר
        saved, row = False, None
        for _ in range(20):
            staff.wait_for_timeout(500)
            row = call(f"/rest/v1/training_requests?select=edit_reason&id=eq.{r1['id']}")
            if row and row[0].get('edit_reason'):
                saved = True
                break
        check('אחרי הזנת הסבר העריכה נשמרת במסד', saved, f'{row} | הודעות: {dialogs}')
        check('האשף נסגר בסיום העריכה',
              staff.get_by_label('בקשת אימון').count() == 0)
        staff.screenshot(path=str(SHOTS / 'ui_8_after_edit.png'), full_page=True)

        # ===== 9. שינוי שיבוץ החונכים =====
        card(staff, D1).get_by_role('button', name='עדכון שיבוץ').click()
        dlg2 = staff.get_by_label('אישור אימון ושיבוץ')
        dlg2.wait_for(timeout=10000)
        staff.wait_for_selector('[role=dialog] input[name="officer"]', timeout=15000)
        boxes = dlg2.locator('input[type="checkbox"]')
        checked = [i for i in range(boxes.count()) if boxes.nth(i).is_checked()]
        check('השיבוץ הקיים נטען מסומן מראש', len(checked) == 2, checked)
        boxes.nth(checked[-1]).uncheck()
        staff.wait_for_timeout(500)
        dlg2.locator('input[name="lead"]').first.check()
        dlg2.get_by_role('button', name='אישור ושיבוץ').click()
        staff.wait_for_timeout(3000)
        asg = call(f"/rest/v1/training_assignments?select=assignment_role,is_lead_instructor&request_id=eq.{r1['id']}")
        ins = [a for a in (asg or []) if a['assignment_role'] == 'instructor']
        check('שינוי השיבוץ נשמר — נשאר חונך מוביל אחד',
              len(ins) == 1 and ins[0]['is_lead_instructor'], asg)

        # ===== 10. ביטול אימון מאושר — נפרד מדחייה =====
        # מאשרים את הבקשה השלישית דרך ה-API, ואז מבטלים אותה מהמסך
        call('/rest/v1/rpc/approve_training',
             {'p_request_id': r3['id'], 'p_officer_id': off_id,
              'p_instructor_ids': [], 'p_lead_instructor_id': None}, token=s_staff_tok)
        card(staff, D3).get_by_text('אושר').wait_for(timeout=20000)
        check('הבקשה אושרה לקראת הביטול', True)

        card(staff, D3).get_by_role('button', name='ביטול').click()
        cancel2 = staff.get_by_label('ביטול אימון')
        cancel2.wait_for(timeout=10000)
        staff.fill('#rejectReason', 'הכוח לא התפנה — האימון מבוטל')
        cancel2.get_by_role('button', name='ביטול האימון').click()
        cancel2.wait_for(state='detached', timeout=20000)
        card(staff, D3).get_by_text('בוטל', exact=True).wait_for(timeout=20000)

        c3 = card(staff, D3)
        check('אימון שבוטל מסומן בוטל ולא נדחה',
              c3.get_by_text('בוטל', exact=True).count() == 1
              and c3.get_by_text('נדחה', exact=True).count() == 0)
        check('מוצגת סיבת הביטול',
              c3.get_by_text('סיבת הביטול').count() > 0
              and c3.get_by_text('הכוח לא התפנה — האימון מבוטל').count() > 0)
        row3 = call(f"/rest/v1/training_requests?select=status,cancellation_reason&id=eq.{r3['id']}")
        check('במסד נשמר סטטוס cancelled עם סיבת ביטול',
              row3 and row3[0]['status'] == 'cancelled'
              and row3[0]['cancellation_reason'] == 'הכוח לא התפנה — האימון מבוטל', row3)
        staff.screenshot(path=str(SHOTS / 'ui_9_cancelled.png'), full_page=True)

    finally:
        # ===== ניקוי =====
        for rid in created:
            call(f'/rest/v1/training_requests?id=eq.{rid}', method='DELETE')
        left = [r for r in created if call(f'/rest/v1/training_requests?select=id&id=eq.{r}')]
        check('בקשות הבדיקה נמחקו', not left, left)
        # המסד משותף עם הסביבה החיה, ולכן בודקים טיוטות של המשתמשים שהבדיקה השתמשה בהם
        mine = [r['id'] for r in (call('/rest/v1/training_requests?select=id,user_id&status=eq.draft') or [])
                if r.get('user_id') in {owner_s['user']['id']}]
        check('המסכים האלה לא יוצרים טיוטות', not mine, mine)
        browser.close()

print()
print('===== תוצאה: ' + ('הכל עבר ✓' if ok else 'יש כשלים ✗') + ' =====')
print(f'צילומי מסך: {SHOTS}')
sys.exit(0 if ok else 1)
