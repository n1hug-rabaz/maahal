#!/usr/bin/python3
"""התראות שמדגישות את היעד שלהן.

כל התראה חייבת לגלול אל האובייקט הספציפי שלה ולהדגיש אותו — לא לנחות
על רשימה כללית. הבדיקה מאמתת שלושה מסלולים:
  1. התראת משוב  → /reports/feedback?focus=<request_id>  (הדגשה + פתיחת הסיכום)
  2. בקשת איפוס  → /password-requests?focus=<reset_id>  (הדגשה + פתיחה)
  3. אימון       → /my-trainings?focus=<request_id>     (הדגשה)
"""
import json
import sys
import urllib.request

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for, BASE, SERVICE  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE}
OWNER = '2789584'  # מגמת הרבנות — רואה הכול

fail = []


def check(name, ok, detail=''):
    print(f"  {'✓' if ok else '✗'} {name} {detail}")
    if not ok:
        fail.append(name)


def get(path):
    return json.loads(urllib.request.urlopen(urllib.request.Request(BASE + path, headers=H), timeout=30).read())


fb = get('/rest/v1/training_feedback?select=id,request_id&request_id=not.is.null&limit=1')
check('נמצאה רשומת משוב לבדיקה', bool(fb), fb)
reset = get('/rest/v1/password_reset_requests?select=id&limit=1')
check('נמצאה בקשת איפוס לבדיקה', bool(reset), reset)
train = get('/rest/v1/training_requests?select=id&limit=1')

with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 900}, is_mobile=True)
    ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(OWNER), 'url': APP}])
    p = ctx.new_page()

    if fb:
        rid = fb[0]['request_id']
        p.goto(f'{APP}/reports/feedback?focus={rid}', wait_until='commit')
        p.wait_for_timeout(6000)
        ring = p.locator('div[data-feedback-id].ring-2')
        check('משוב: הדגשה על הרשומה', ring.count() == 1, ring.count())
        check('משוב: לא נפתח דיאלוג', p.locator('[role=dialog]').count() == 0, p.locator('[role=dialog]').count())
        box = ring.first.bounding_box() if ring.count() else None
        check('משוב: הרשומה נגללה למסך', bool(box) and 0 <= box['y'] <= 900, box and round(box['y']))
        p.screenshot(path='/tmp/focus_feedback.png')

    if reset:
        p.goto(f'{APP}/password-requests?focus={reset[0]["id"]}', wait_until='commit')
        p.wait_for_timeout(6000)
        ring = p.locator('button[data-reset-id].ring-2')
        check('איפוס: הדגשה על הבקשה', ring.count() == 1, ring.count())
        check('איפוס: לא נפתח דיאלוג', p.locator('[role=dialog]').count() == 0, p.locator('[role=dialog]').count())
        p.screenshot(path='/tmp/focus_reset.png')

    if train:
        p.goto(f'{APP}/my-trainings?focus={train[0]["id"]}', wait_until='commit')
        p.wait_for_timeout(6000)
        ring = p.locator('div[data-request-id].ring-2')
        check('אימון: הדגשה על הכרטיס', ring.count() >= 1, ring.count())

    ctx.close(); b.close()

print(f"\n{'כל הבדיקות עברו' if not fail else 'כשלים: ' + ', '.join(fail)}")
sys.exit(1 if fail else 0)
