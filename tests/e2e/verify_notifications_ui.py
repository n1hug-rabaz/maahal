"""אימות ממשק ההתראות: פעמון, מונה חי, ותיבת דואר.

ההתראות נוצרות במסד, ולכן הבדיקה יוצרת בקשה אמיתית בזמן שהמסך פתוח,
ובודקת שהפעמון של מקבל ההתראה מתעדכן לבד ותיבת הדואר מציגה אותה.
"""
import base64
import json
import sys
import urllib.error
import urllib.request
from datetime import date, timedelta
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
BASE = 'http://127.0.0.1:3111'
SHOTS = ROOT / 'tests' / 'e2e' / 'screenshots'
env = {}
for line in open(ROOT / '.env.local'):
    line = line.strip()
    if '=' in line and not line.startswith('#'):
        k, v = line.split('=', 1)
        env[k] = v.strip().strip('"')

URL = env['NEXT_PUBLIC_SUPABASE_URL'].rstrip('/')
ANON = env['NEXT_PUBLIC_SUPABASE_ANON_KEY']
SRV = env['SUPABASE_SERVICE_ROLE_KEY']
COOKIE = f"sb-{URL.split('//')[1].split('.')[0]}-auth-token"

OWNER = '1306562'     # מזמין האימון
SUPER = '2789584'     # מגמת הרבנות — מקבלת התראה על בקשה חדשה

D1 = (date.today() + timedelta(days=40)).isoformat()


def dmy(iso):
    y, m, d = iso.split('-')
    return f'{d}/{m}/{y}'
created = []
ok = True


def call(path, payload=None, key=None, token=None, method=None, prefer=None):
    m = method or ('POST' if payload is not None else 'GET')
    h = {'apikey': ANON, 'Content-Type': 'application/json'}
    h['Authorization'] = 'Bearer ' + (token or key or SRV)
    if prefer:
        h['Prefer'] = prefer
    r = urllib.request.Request(URL + path, data=json.dumps(payload).encode() if payload is not None else None,
                              headers=h, method=m)
    try:
        b = urllib.request.urlopen(r, timeout=30).read().decode()
        return json.loads(b) if b.strip() else None
    except urllib.error.HTTPError as e:
        b = e.read().decode()
        try:
            j = json.loads(b)
            return {'__err__': j.get('message') or b[:200]}
        except Exception:
            return {'__err__': b[:200]}


def check(label, cond, detail=''):
    global ok
    print(('  ✓ ' if cond else '  ✗ FAIL ') + label + ('' if cond else '  -> ' + str(detail)))
    if not cond:
        ok = False


def login(pid):
    link = call('/auth/v1/admin/generate_link', {'type': 'magiclink', 'email': f'{pid}@maal.com'}, key=SRV)
    s = call('/auth/v1/verify', {'type': 'magiclink', 'token_hash': link['hashed_token']}, key=SRV)
    sess = {k: s[k] for k in ('access_token', 'token_type', 'expires_in', 'expires_at', 'refresh_token')}
    sess['user'] = s['user']
    return 'base64-' + base64.urlsafe_b64encode(json.dumps(sess).encode()).decode(), s['user']['id']


def unread_for(uid):
    rows = call(f'/rest/v1/notifications?select=id&user_id=eq.{uid}&read_at=is.null', key=SRV) or []
    return len(rows)


try:
    owner_cookie, owner_uid = login(OWNER)
    staff_cookie, staff_uid = login(SUPER)
    before = unread_for(staff_uid)

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(viewport={'width': 1440, 'height': 1000}, locale='he-IL')
        ctx.add_cookies([{'name': COOKIE, 'value': staff_cookie, 'url': BASE}])
        page = ctx.new_page()

        # ===== 1. הפעמון בהדר =====
        page.goto(BASE + '/dashboard')
        page.wait_for_selector('button[aria-label="התראות"]', timeout=25000)
        check('פעמון ההתראות מופיע בהדר', True)

        # ===== 2. בקשה חדשה בזמן שהמסך פתוח ⇒ ההתראה מגיעה חיה =====
        row = call('/rest/v1/training_requests', {
            'user_id': owner_uid,
            'status': 'pending',
            'request_data': {
                'trainingIds': [1], 'times': [{'date': D1, 'startTime': '08:00', 'endTime': '10:00'}],
                'locationType': 'mal', 'zone': 'south', 'unitCode': 'תוכי 99',
                'contactPerson': {'name': 'דוד כהן', 'phone': '050-0000000'},
                'forceSize': {'commandersCustom': 1, 'soldiersCustom': 5},
            },
        }, prefer='return=representation')
        rid = row[0]['id']
        created.append(rid)

        page.wait_for_selector('button[aria-label="התראות"] span', timeout=25000)
        badge = page.locator('button[aria-label="התראות"] span').first.inner_text()
        check('המונה על הפעמון מתעדכן בלי רענון', badge.strip().isdigit() and int(badge) >= 1, badge)
        check('נוצרה התראה במסד למגמת הרבנות', unread_for(staff_uid) > before)

        # ===== 3. חלון ההתראות =====
        page.locator('button[aria-label="התראות"]').click()
        page.wait_for_selector('text=נכנסה בקשת אימון חדשה', timeout=15000)
        check('חלון ההתראות מציג את הבקשה החדשה', True)
        panel = page.locator('text=לתיבת הדואר').first
        check('יש קישור לתיבת הדואר', panel.count() > 0)
        page.screenshot(path=str(SHOTS / 'notif_1_bell.png'))

        # ===== 4. תיבת הדואר =====
        panel.click()
        page.wait_for_url('**/notifications', timeout=15000)
        page.wait_for_selector('text=תיבת דואר', timeout=15000)
        page.wait_for_selector('text=נכנסה בקשת אימון חדשה', timeout=15000)
        check('תיבת הדואר מציגה את ההתראה', True)
        check('ההתראה מסומנת כלא נקראה', page.locator('text=שלא נקראו').count() > 0)
        page.screenshot(path=str(SHOTS / 'notif_2_inbox.png'), full_page=True)

        # ===== 5. סימון על כרטיס האימון, וירידה אחרי התייחסות =====
        page.goto(BASE + '/my-trainings')
        page.wait_for_selector(f'text={dmy(D1)}', timeout=25000)
        page.wait_for_timeout(1500)
        card_staff = page.locator('div.bg-white.rounded-xl', has_text=dmy(D1)).first
        check('כרטיס עם התראה שלא נקראה מסומן בנקודה אדומה',
              card_staff.locator('span.bg-red-500').count() >= 1,
              card_staff.inner_text()[:80])
        page.screenshot(path=str(SHOTS / 'notif_3_dot.png'), full_page=True)

        card_staff.click()
        page.wait_for_timeout(3000)
        check('אחרי לחיצה על הכרטיס הסימון יורד',
              card_staff.locator('span.bg-red-500').count() == 0)
        notes_left = call(f'/rest/v1/notifications?select=id&user_id=eq.{staff_uid}&request_id=eq.{rid}', key=SRV) or []
        check('ההתראה נשארת בתיבת הדואר', len(notes_left) >= 1, len(notes_left))

        # ===== 6. קישור ההתראה מוביל לאימון עצמו =====
        page.goto(BASE + '/notifications')
        page.wait_for_selector('text=תיבת דואר', timeout=20000)
        page.locator('a', has_text='נכנסה בקשת אימון חדשה').first.click()
        page.wait_for_url('**/my-trainings?focus=*', timeout=15000)
        check('לחיצה על התראה מובילה לאימון עצמו', 'focus=' in page.url, page.url)
        page.wait_for_timeout(2500)
        page.screenshot(path=str(SHOTS / 'notif_4_deeplink.png'), full_page=True)

        # ===== 7. הפעמון מציג רק מה שלא נקרא =====
        # יוצרים התראה חדשה כדי לבדוק את המחיקה מהפעמון
        row2 = call('/rest/v1/training_requests', {
            'user_id': owner_uid, 'status': 'pending',
            'request_data': {'trainingIds': [2],
                             'times': [{'date': (date.today() + timedelta(days=41)).isoformat(),
                                        'startTime': '08:00', 'endTime': '10:00'}],
                             'locationType': 'mal', 'zone': 'south', 'unitCode': 'תוכי 99',
                             'contactPerson': {'name': 'דוד כהן', 'phone': '050-0000000'},
                             'forceSize': {'commandersCustom': 1, 'soldiersCustom': 5}},
        }, prefer='return=representation')
        created.append(row2[0]['id'])

        page.goto(BASE + '/notifications')
        page.wait_for_selector('text=תיבת דואר', timeout=20000)
        page.get_by_role('button', name='סמן הכל כנקרא').click()
        page.wait_for_timeout(2500)
        check('אחרי סימון אין התראות שלא נקראו', unread_for(staff_uid) == 0, unread_for(staff_uid))
        page.locator('button[aria-label="התראות"]').click()
        page.wait_for_timeout(1500)
        check('הפעמון מתרוקן אחרי סימון הכל כנקרא',
              page.get_by_text('אין התראות חדשות').count() > 0)

        # ===== 8. שורת הרשאות בתפריט הפרופיל =====
        # סוגרים את חלון ההתראות (הוא פותח שכבת רקע שחוסמת לחיצות)
        page.locator('div.fixed.inset-0.z-40').first.click()
        page.wait_for_timeout(800)
        page.locator('header button.rounded-full').first.click()
        page.wait_for_timeout(900)
        page.get_by_role('menuitem', name='הרשאות').click()
        page.wait_for_timeout(1200)
        check('נפתח חלון הרשאות עם מתג ההתראות',
              page.get_by_role('switch', name='קבלת התראות').count() == 1)
        page.screenshot(path=str(SHOTS / 'notif_5_permissions.png'))

        browser.close()

finally:
    print('\n--- ניקוי ---')
    for rid in created:
        call(f'/rest/v1/training_requests?id=eq.{rid}', method='DELETE', key=SRV)
    left = [r for r in created if call(f'/rest/v1/training_requests?select=id&id=eq.{r}', key=SRV)]
    check('בקשות הבדיקה נמחקו', not left, left)

print()
print('===== תוצאה: ' + ('הכל עבר ✓' if ok else 'יש כשלים ✗') + ' =====')
sys.exit(0 if ok else 1)
