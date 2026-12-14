#!/usr/bin/python3
"""מדידת מעברים חלקים ואפס ריצוד — E2E, מול build מקומי.

לכל מעבר ניווט בין פריטי הניווט נמדדים:
  1. CLS של אזור התוכן (data-testid=app-main) — חציון ומקסימום על 3 חזרות
  2. הקפיצה הבודדת הגדולה ביותר
  3. מסגרות ריקות — דגימה שבה אזור התוכן התרוקן
  4. שגיאות ואזהרות קונסולה, כולל hydration

בנוסף: פתיחת פיצ'ר (כרטיס אימון → מוֹדאל) ומצב prefers-reduced-motion.

הרצה:  /usr/bin/python3 tests/e2e/measure_transitions.py
יציאה: 0 = כל הספים עומדים, 1 = ממצא פתוח
דוח:   tests/e2e/transitions_report.json
"""
import json
import os
import statistics
import sys

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
USER = os.environ.get('MAAL_USER', '9000011')   # 9000011=חייל, 2789584=מגמת הרבנות
REPS = int(os.environ.get('MAAL_REPS', '3'))
CLS_MAX = 0.1
SHIFT_MAX = 0.05
NAV = ('/dashboard', '/my-trainings', '/my-requests', '/soldiers', '/reports', '/lectures')

INIT = """
window.__cls = 0;
window.__shifts = [];
new PerformanceObserver((list) => {
  for (const e of list.getEntries()) {
    if (!e.hadRecentInput) { window.__cls += e.value; window.__shifts.push(e.value); }
  }
}).observe({ type: 'layout-shift', buffered: true });

window.__samples = [];
window.__timer = setInterval(() => {
  const main = document.querySelector('[data-testid=app-main]');
  if (!main) return;
  window.__samples.push({ n: main.querySelectorAll('*').length });
  if (window.__samples.length > 300) window.__samples.shift();
}, 40);

window.__reset = () => { window.__cls = 0; window.__shifts = []; window.__samples = []; };
"""

COLLECT = """() => ({
    cls: Math.round(window.__cls * 1000) / 1000,
    shifts: window.__shifts.length,
    biggest: window.__shifts.length ? Math.round(Math.max(...window.__shifts) * 1000) / 1000 : 0,
    empty: window.__samples.filter(s => s.n < 5).length,
    samples: window.__samples.length,
    path: location.pathname,
})"""


def reveal(page, to):
    """מחזיר קישור גלוי ליעד. במובייל היעד עשוי לשבת בתוך פאנל 'עוד'."""
    link = page.locator(f'a[href="{to}"]:visible').first
    if link.count():
        return link
    more = page.get_by_role('button', name='עוד')
    if more.count():
        more.first.click()
        page.wait_for_timeout(400)
        link = page.locator(f'a[href="{to}"]:visible').first
    return link if link.count() else None


def content_signature(page):
    return page.evaluate("""() => {
        const m = document.querySelector('[data-testid=app-main]');
        if (!m) return '';
        const t = (m.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 160);
        return t + '|' + m.querySelectorAll('*').length;
    }""")


def time_to_content(page, before_sig, limit_ms=6000):
    """זמן מהקליק עד שהתוכן באזור הראשי התחלף ואינו שלד."""
    step = 50
    waited = 0
    while waited < limit_ms:
        ready = page.evaluate("""(before) => {
            const m = document.querySelector('[data-testid=app-main]');
            if (!m) return false;
            const busy = m.querySelector('[aria-busy=true]');
            const t = (m.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 160);
            const sig = t + '|' + m.querySelectorAll('*').length;
            return !busy && sig !== before;
        }""", before_sig)
        if ready:
            return waited
        page.wait_for_timeout(step)
        waited += step
    return limit_ms


def measure_pair(page, errors, frm, to):
    page.goto(APP + frm, wait_until='commit')
    page.wait_for_timeout(1400)
    link = reveal(page, to)
    if link is None:
        return None
    page.evaluate('window.__reset && window.__reset()')
    errors.clear()
    before_res = page.evaluate("() => performance.getEntriesByType('resource').length")
    before_sig = content_signature(page)
    link.click()
    ttc = time_to_content(page, before_sig)
    page.wait_for_timeout(900)
    d = page.evaluate(COLLECT)
    # כמה בקשות רשת נוספו, ומה סך משכן
    net = page.evaluate("""(before) => {
        const all = performance.getEntriesByType('resource').slice(before);
        return { n: all.length, ms: Math.round(all.reduce((a, e) => a + (e.duration || 0), 0)) };
    }""", before_res)
    d['console'] = list(errors)
    d['from'], d['to'] = frm, to
    d['ttc'] = ttc
    d['reqs'] = net['n']
    d['net_ms'] = net['ms']
    return d


def attach_console(page, errors):
    page.on('console', lambda m: errors.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
    page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))


def main():
    rows, feature, reduced = [], None, None
    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # ── מובייל: 3 חזרות לכל מעבר ──
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
        ctx.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(USER), 'url': APP}])
        page = ctx.new_page()
        page.add_init_script(INIT)
        errors = []
        attach_console(page, errors)
        page.goto(APP + '/dashboard', wait_until='commit')
        # אם הסשן בוטל (שימוש חוזר באותו refresh token מכמה הקשרים) —
        # הדפדפן נזרק ל-/login. מרעננים סשן פעם אחת ומנסים שוב, במקום
        # לדווח כשל מוצר על תקלת התחברות של הכלי.
        if '/login' in page.url:
            page.context.clear_cookies()
            import subprocess, os
            cache = '/tmp/maal_e2e_sessions.json'
            if os.path.exists(cache):
                import json as _json
                d = _json.loads(io.open(cache, encoding='utf-8').read())
                d.pop(USER, None)
                io.open(cache, 'w', encoding='utf-8').write(_json.dumps(d))
            page.context.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(USER), 'url': APP}])
            page.goto(APP + '/dashboard', wait_until='commit')
        # ממתינים לאזור התוכן עצמו: בדיקת הבקרה מזריקה לתוכו אלמנט,
        # ובלי ההמתנה היא נפלה כשלא היה עדיין DOM.
        page.wait_for_selector('[data-testid=app-main]', timeout=20000)
        page.wait_for_timeout(2500)

        # בקרת מדידה: מכניסים אלמנט בגובה 120px לראש התוכן ומוודאים שהמדד מזהה קפיצה.
        # בלי זה, "0" יכול להיות מדד שבור ולא מעבר חלק.
        page.evaluate("""() => {
            window.__reset();
            const d = document.createElement('div');
            d.id = '__probe'; d.style.height = '120px';
            document.querySelector('[data-testid=app-main]').prepend(d);
        }""")
        page.wait_for_timeout(500)
        control = page.evaluate(COLLECT)
        page.evaluate("() => document.getElementById('__probe')?.remove()")
        if control['cls'] <= 0:
            print('בקרת מדידה נכשלה: המדד לא זיהה קפיצה מכוונת — אין לדווח 0')
            sys.exit(2)
        print(f"בקרת מדידה: זוהתה קפיצה מכוונת CLS={control['cls']}")

        for frm in NAV:
            for to in NAV:
                if frm == to:
                    continue
                reps = [r for r in (measure_pair(page, errors, frm, to) for _ in range(REPS)) if r]
                if not reps:
                    continue
                rows.append({
                    'viewport': 'mobile', 'from': frm, 'to': to,
                    'cls_median': round(statistics.median(r['cls'] for r in reps), 3),
                    'cls_max': max(r['cls'] for r in reps),
                    'biggest': max(r['biggest'] for r in reps),
                    'empty': max(r['empty'] for r in reps),
                    'ttc': round(statistics.median(r['ttc'] for r in reps)),
                    'reqs': round(statistics.median(r['reqs'] for r in reps)),
                    'net_ms': round(statistics.median(r['net_ms'] for r in reps)),
                    'console': sorted({c for r in reps for c in r['console']}),
                })

        # ── פתיחת פיצ'ר ──
        page.goto(APP + '/my-trainings', wait_until='commit')
        page.wait_for_timeout(2200)
        page.evaluate('window.__reset && window.__reset()')
        errors.clear()
        card = page.locator('div[data-request-id], button').filter(has_text='מטווח').first
        if card.count():
            card.click()
            page.wait_for_timeout(1300)
            d = page.evaluate(COLLECT)
            feature = {'cls': d['cls'], 'biggest': d['biggest'], 'empty': d['empty'],
                       'console': sorted(set(errors))}
        ctx.close()

        # ── דסקטופ: חזרה אחת לכל מעבר ──
        ctx2 = browser.new_context(viewport={'width': 1280, 'height': 900})
        ctx2.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(USER), 'url': APP}])
        page2 = ctx2.new_page()
        page2.add_init_script(INIT)
        err2 = []
        attach_console(page2, err2)
        page2.goto(APP + '/dashboard', wait_until='commit')
        page2.wait_for_timeout(3500)
        for frm in NAV:
            for to in NAV:
                if frm == to:
                    continue
                r = measure_pair(page2, err2, frm, to)
                if r:
                    rows.append({
                        'viewport': 'desktop', 'from': frm, 'to': to,
                        'cls_median': r['cls'], 'cls_max': r['cls'],
                        'biggest': r['biggest'], 'empty': r['empty'],
                        'ttc': r['ttc'], 'reqs': r['reqs'], 'net_ms': r['net_ms'],
                        'console': sorted(set(r['console'])),
                    })
        ctx2.close()

        # ── prefers-reduced-motion ──
        ctx3 = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, reduced_motion='reduce')
        ctx3.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(USER), 'url': APP}])
        page3 = ctx3.new_page()
        page3.add_init_script(INIT)
        err3 = []
        page3.on('pageerror', lambda e: err3.append(str(e)))
        page3.goto(APP + '/dashboard', wait_until='commit')
        page3.wait_for_timeout(3000)
        r = measure_pair(page3, err3, '/dashboard', '/my-trainings')
        if r:
            reduced = {'cls': r['cls'], 'biggest': r['biggest'], 'console': sorted(set(r['console']))}
        ctx3.close()
        browser.close()

    # ── שער ──
    fails = []
    for r in rows:
        why = []
        if r['cls_max'] > CLS_MAX:
            why.append(f"CLS {r['cls_max']}")
        if r['biggest'] > SHIFT_MAX:
            why.append(f"shift {r['biggest']}")
        if r['empty'] > 0:
            why.append(f"ריקים {r['empty']}")
        if r['console']:
            why.append(f"קונסולה {len(r['console'])}")
        r['status'] = 'fail' if why else 'ok'
        if why:
            fails.append((r, why))

    print(f"\n{'viewport':<9} {'from':<14} {'to':<14} {'CLS':>6} {'max':>6} {'shift':>6} {'rיק':>5} {'ttc':>6} {'req':>4} {'netms':>6}  status")
    for r in rows:
        print(f"{r['viewport']:<9} {r['from']:<14} {r['to']:<14} {r['cls_median']:>6} "
              f"{r['cls_max']:>6} {r['biggest']:>6} {r['empty']:>5} {r.get('ttc',0):>6} "
              f"{r.get('reqs',0):>4} {r.get('net_ms',0):>6}  {r['status']}")

    if feature:
        print(f"\nפתיחת פיצ'ר: CLS={feature['cls']} shift={feature['biggest']} ריקים={feature['empty']} "
              f"קונסולה={len(feature['console'])}")
    if reduced:
        print(f"reduced-motion: CLS={reduced['cls']} shift={reduced['biggest']} קונסולה={len(reduced['console'])}")

    with open('/home/david/maal/tests/e2e/transitions_report.json', 'w', encoding='utf-8') as f:
        json.dump({'rows': rows, 'feature': feature, 'reduced_motion': reduced,
                   'thresholds': {'cls': CLS_MAX, 'shift': SHIFT_MAX}}, f, ensure_ascii=False, indent=1)

    print(f"\nנמדדו {len(rows)} מעברים | ממצאים: {len(fails)}")
    for r, why in fails[:12]:
        print(f"  ✗ {r['viewport']} {r['from']} → {r['to']}: {', '.join(why)}")
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
