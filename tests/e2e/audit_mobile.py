"""סקירת מובייל E2E: כל תפקיד, כל מסך, עם מדידות.

עובר על כל מסך שהתפקיד מורשה לראות, מצלם, ומודד:
  * גלילה אופקית מיותרת (תוכן שגולש מהמסך)
  * יעדי נגיעה קטנים מדי (מתחת ל-44px — הסטנדרט למובייל)
  * עומס בסרגל הניווט התחתון (מספר פריטים ורוחבם)
  * טקסט שנחתך

התוצאות נכתבות לקובץ JSON, כדי שהדוח יישען על מספרים ולא על התרשמות.
"""
import base64
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
BASE = 'http://127.0.0.1:3111'
OUT = ROOT / 'tests' / 'e2e' / 'screenshots' / 'mobile'
OUT.mkdir(parents=True, exist_ok=True)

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

ROLES = [
    ('2789584', 'super_admin', 'מגמת הרבנות'),
    ('1977107', 'division_admin', 'מפקד המגמה'),
    ('3281755', 'admin', 'קצין'),
    ('9545328', 'instructor', 'חונך'),
    ('1306562', 'user', 'משתמש רגיל'),
]
# /orders הוסר מהמערכת (מיגרציה 073) — אין route כזה, ובדיקה שלו דיווחה "תקין" על 404.
ROUTES = ['/dashboard', '/users', '/soldiers', '/my-trainings', '/notifications',
          '/trainings', '/lectures', '/reports', '/my-requests']

MEASURE = """() => {
  const vw = window.innerWidth;
  const out = {
    vw,
    scrollWidth: document.documentElement.scrollWidth,
    overflowX: document.documentElement.scrollWidth > vw + 1,
    overflowEls: [],
    smallTargets: [],
    nav: null,
    clipped: [],
  };

  // אלמנטים שגולשים מהמסך
  document.querySelectorAll('body *').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > vw + 2 || r.left < -2) && el.children.length === 0) {
      out.overflowEls.push({ tag: el.tagName, cls: (el.className || '').toString().slice(0, 60),
                             text: (el.textContent || '').trim().slice(0, 30),
                             left: Math.round(r.left), right: Math.round(r.right) });
    }
  });

  // יעדי נגיעה
  document.querySelectorAll('button, a, input, select, [role="switch"]').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    if (r.height < 44 || r.width < 44) {
      out.smallTargets.push({ tag: el.tagName, text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 22),
                              w: Math.round(r.width), h: Math.round(r.height) });
    }
  });

  // טקסט שנחתך
  document.querySelectorAll('h1, h2, h3, h4, p, span, td, th').forEach((el) => {
    if (el.children.length === 0 && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
      out.clipped.push({ text: (el.textContent || '').trim().slice(0, 30), sw: el.scrollWidth, cw: el.clientWidth });
    }
  });

  // סרגל הניווט התחתון
  const nav = document.querySelector('nav');
  if (nav) {
    const items = nav.querySelectorAll('a, button');
    const first = items[0]?.getBoundingClientRect();
    out.nav = { count: items.length,
                itemWidth: first ? Math.round(first.width) : 0,
                navHeight: Math.round(nav.getBoundingClientRect().height),
                labels: Array.from(items).map((i) => (i.textContent || '').trim().slice(0, 14)) };
  }
  return out;
}"""


def call(path, payload=None, key=None):
    r = urllib.request.Request(URL + path, data=json.dumps(payload).encode() if payload else None,
                               headers={'apikey': ANON, 'Authorization': 'Bearer ' + (key or SRV),
                                        'Content-Type': 'application/json'},
                               method='POST' if payload else 'GET')
    b = urllib.request.urlopen(r, timeout=30).read().decode()
    return json.loads(b) if b.strip() else None


def login(pid):
    link = call('/auth/v1/admin/generate_link', {'type': 'magiclink', 'email': f'{pid}@maal.com'})
    s = call('/auth/v1/verify', {'type': 'magiclink', 'token_hash': link['hashed_token']})
    sess = {k: s[k] for k in ('access_token', 'token_type', 'expires_in', 'expires_at', 'refresh_token')}
    sess['user'] = s['user']
    return 'base64-' + base64.urlsafe_b64encode(json.dumps(sess).encode()).decode()


report = {}
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for pid, role, label in ROLES:
        cookie = login(pid)
        ctx = browser.new_context(viewport={'width': 390, 'height': 844},
                                  device_scale_factor=2, is_mobile=True, has_touch=True, locale='he-IL')
        ctx.add_cookies([{'name': COOKIE, 'value': cookie, 'url': BASE}])
        page = ctx.new_page()
        report[role] = {'label': label, 'screens': {}}
        for route in ROUTES:
            name = route.strip('/').replace('/', '_') or 'dashboard'
            try:
                page.goto(BASE + route, wait_until='domcontentloaded')
                page.wait_for_timeout(2600)
                landed = page.url.replace(BASE, '')
                shot = OUT / f'{role}_{name}.png'
                page.screenshot(path=str(shot), full_page=True)
                data = page.evaluate(MEASURE)
                body_txt = page.locator('body').inner_text()[:500]
                title = page.title()
                report[role]['screens'][route] = {
                    'landed': landed,
                    'redirected': landed != route,
                    'not_found': ('404' in title) or ('could not be found' in body_txt)
                                 or ('This page could not be found' in body_txt),
                    'overflowX': data['overflowX'],
                    'overflowCount': len(data['overflowEls']),
                    'smallTargets': data['smallTargets'],
                    'clipped': data['clipped'],
                    'nav': data['nav'],
                    'shot': str(shot.relative_to(ROOT)),
                }
            except Exception as e:
                report[role]['screens'][route] = {'error': str(e)[:120]}
        ctx.close()
    browser.close()

(ROOT / 'tests' / 'e2e' / 'mobile_report.json').write_text(
    json.dumps(report, ensure_ascii=False, indent=1))

print('=== סיכום מדידות ===')
for role, info in report.items():
    print(f"\n{info['label']} ({role}):")
    for route, m in info['screens'].items():
        if 'error' in m:
            print(f'  {route:<16} שגיאה: {m["error"][:60]}')
            continue
        flag = []
        if m['redirected']:
            flag.append(f"הופנה ל-{m['landed']}")
        if m['overflowX']:
            flag.append(f"גלישה אופקית ({m['overflowCount']})")
        if len(m['smallTargets']) > 0:
            flag.append(f"{len(m['smallTargets'])} יעדים קטנים")
        if m['clipped']:
            flag.append(f"{len(m['clipped'])} טקסטים חתוכים")
        nav = m['nav']
        navtxt = f" | ניווט: {nav['count']} פריטים ברוחב {nav['itemWidth']}px" if nav else ' | אין סרגל תחתון'
        if m.get('not_found'):
            flag.append('הדף לא נמצא (404)')
        print(f"  {route:<16} {' · '.join(flag) if flag else 'תקין'}{navtxt}")

# שער: כל בעיה אמיתית היא כשל. הפניה (redirected) לבדה אינה כשל — היא הרשאה.
problems = []
for role, info in report.items():
    for route, m in info['screens'].items():
        if 'error' in m:
            problems.append(f'{role} {route}: שגיאה — {m["error"][:60]}')
            continue
        if m.get('not_found'):
            problems.append(f'{role} {route}: הדף לא נמצא')
        if m['overflowX']:
            problems.append(f'{role} {route}: גלישה אופקית ({m["overflowCount"]})')
        if m['clipped']:
            problems.append(f'{role} {route}: טקסט חתוך ({len(m["clipped"])})')
        if m['smallTargets']:
            problems.append(f'{role} {route}: {len(m["smallTargets"])} יעדי נגיעה מתחת ל-44px')

print(f'\nבעיות: {len(problems)}')
for x in problems:
    print('  ✗', x)
raise SystemExit(1 if problems else 0)
