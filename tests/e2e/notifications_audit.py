#!/usr/bin/python3
"""ביקורת מערך ההתראות — אינוור�טר, קישורים, קריאה, תזכורות וניקוי.

כתיבה היחידה: שורות בדיקה תחת '[QA]' שנמחקות בסוף הריצה.
"""
import json
import sys
import urllib.request

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import BASE, SERVICE, COOKIE_NAME, cookie_for  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE,
     'Content-Type': 'application/json', 'Prefer': 'return=representation'}

TYPES = [
    ('training_created', 'בקשה חדשה'),
    ('training_approved', 'אושר'),
    ('training_rejected', 'נדחה'),
    ('training_cancelled', 'בוטל'),
    ('training_updated', 'עודכן'),
    ('training_assigned', 'שיבוץ'),
    ('training_lead_assigned', 'חונך מוביל'),
    ('training_unassigned', 'הוסרת'),
    ('training_reminder', 'תזכורת'),
    ('training_completed', 'הסתיים'),
    ('feedback_received', 'משוב'),
    ('password_reset', 'איפוס סיסמה'),
    ('request_stale', 'ממתין לאישור'),
]


def get(path):
    req = urllib.request.Request(BASE + '/rest/v1/' + path, headers=H)
    return json.loads(urllib.request.urlopen(req, timeout=40).read())


def post(path, payload):
    req = urllib.request.Request(BASE + '/rest/v1/' + path, headers=H,
                                 data=json.dumps(payload).encode(), method='POST')
    return json.loads(urllib.request.urlopen(req, timeout=40).read())


def delete(path):
    req = urllib.request.Request(BASE + '/rest/v1/' + path, headers=H, method='DELETE')
    urllib.request.urlopen(req, timeout=40)


def main():
    users = get('users?select=id,personal_id,role,notifications_enabled&personal_id=in.(9000011,1977107)')
    uid = next(u['id'] for u in users if u['personal_id'] == '9000011')
    req_id = get('training_requests?select=id&limit=1')[0]['id']

    # ── אינוונטרי ─────────────────────────────────────────────
    rows = get('notifications?select=type')
    live = {}
    for r in rows:
        live[r['type']] = live.get(r['type'], 0) + 1
    print('INVENTORY')
    for t, label in TYPES:
        print(f'  {t:<26} {label:<14} קיים במסד: {live.get(t, 0)}')

    # ── יצירת התראות בדיקה ───────────────────────────────────
    payload = [{'user_id': uid, 'type': t, 'request_id': req_id,
                'title': f'[QA] {t}', 'body': 'בדיקת מערך', 'data': {}}
               for t, _ in TYPES]
    created = post('notifications', payload)
    ids = [c['id'] for c in created]
    print(f'\nנוצרו {len(ids)} התראות בדיקה')

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
        ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for('9000011'), 'url': APP}])
        p = ctx.new_page()
        p.goto(APP + '/notifications', wait_until='commit')
        p.wait_for_timeout(7000)

        print('\nLINKS')
        bad = 0
        for t, _ in TYPES:
            el = p.locator(f'a:has-text("[QA] {t}")').first
            href = el.get_attribute('href') if el.count() else None
            expect = {
                'training_completed': f'/feedback/{req_id}',
                # דוח המשוב תומך במיקוד לרשומה (?focus=) במכוון
                'feedback_received': '/reports/feedback?focus=',
                'password_reset': '/password-requests',
            }.get(t, f'/my-trainings?focus={req_id}')
            if expect.endswith('?focus='):
                ok = bool(href) and href.startswith(expect)
            else:
                ok = href == expect
            bad += 0 if ok else 1
            print(f'  {"✓" if ok else "✗"} {t:<26} {href}')

        # קריאה — סימון אחת ובדיקת ספירה
        before = p.locator('text=סימון').count()
        first = p.locator('a:has-text("[QA] training_created")').first
        if first.count():
            first.click()
            p.wait_for_timeout(2500)
        read = get(f'notifications?id=eq.{ids[0]}&select=read_at')[0]['read_at']
        print(f'\nREAD: read_at נכתב: {bool(read)} | כפתורי סימון לפני: {before}')
        ctx.close()
        b.close()

    # ── ניקוי ────────────────────────────────────────────────
    delete('notifications?title=like.[QA]*')
    left = get('notifications?select=id&title=like.[QA]*')
    print(f'ניקוי: נותרו {len(left)} שורות בדיקה')

    # ── תזכורות ─────────────────────────────────────────────
    tomorrow = get("training_requests?select=id,status&status=eq.approved")
    print(f'\nREMINDERS: בקשות מאושרות = {len(tomorrow)} | תזכורות שנוצרו אי פעם = {live.get("training_reminder", 0)}')
    stale = get('training_requests?select=id&status=eq.pending')
    print(f'STALE: בקשות ממתינות = {len(stale)} | התראות request_stale = {live.get("request_stale", 0)}')

    # ── ניקוי ומדיניות ───────────────────────────────────────
    all_n = get('notifications?select=id,read_at,pushed_at')
    read_n = [n for n in all_n if n['read_at']]
    pushed = [n for n in all_n if n['pushed_at']]
    print(f'\nCLEANUP: סה"כ {len(all_n)} | יימחקו בשישי (נקראו) {len(read_n)} | נשלחו לדפדפן {len(pushed)}')
    return 1 if bad else 0


if __name__ == '__main__':
    raise SystemExit(main())
