#!/usr/bin/python3
"""אבחון טעינה: מפל בקשות ותנועות DOM במעבר למסך.

מודד עבור מעבר נתון:
  1. כל בקשת רשת: מתי התחילה, מתי נגמרה, ומשך
  2. מסלול ההמתנה האמיתי: הזמן עד שהבקשה האחרונה מסתיימת
  3. תנועות DOM באזור התוכן: מתי, כמה, ומתי התוכן התייצב
  4. גלים: קיבוץ התנועות לחלונות של 100ms

הרצה: /usr/bin/python3 tests/e2e/diagnose_load.py [from] [to]
"""
import json
import sys

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import COOKIE_NAME, cookie_for  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'http://127.0.0.1:3111'
USER = __import__('os').environ.get('MAAL_USER','2789584')

INIT = """
window.__mut = [];
window.__t0 = 0;
window.__res = 0;
window.__reset = () => { window.__mut = []; window.__t0 = performance.now();
  window.__res = performance.getEntriesByType('resource').length; };

(function attach() {
  if (!document.documentElement) { setTimeout(attach, 10); return; }
  try {
    new MutationObserver((list) => {
      const t = performance.now();
      for (const m of list) window.__mut.push(Math.round(t));
    }).observe(document.documentElement, { subtree: true, childList: true,
                                          characterData: true, attributes: true });
    window.__mutReady = true;
  } catch (e) { window.__mutError = String(e); }
})();
"""

COLLECT = """() => {
  const t0 = window.__t0;
  const all = performance.getEntriesByType('resource').slice(window.__res);
  const reqs = all.map(e => ({ u: e.name.replace(location.origin, '').slice(0, 90),
                               s: Math.round(e.startTime - t0), d: Math.round(e.duration) }));
  const muts = window.__mut.map(t => t - t0).filter(t => t >= 0);
  const buckets = {};
  for (const t of muts) { const b = Math.floor(t / 100) * 100; buckets[b] = (buckets[b] || 0) + 1; }
  return { reqs, mutCount: muts.length,
           firstMut: muts.length ? Math.min(...muts) : null,
           lastMut: muts.length ? Math.max(...muts) : null,
           buckets };
}"""


def run(frm, to):
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        c = b.new_context(viewport={'width': 1280, 'height': 900})
        c.add_cookies([{'name': COOKIE_NAME, 'value': cookie_for(USER), 'url': APP}])
        p = c.new_page()
        p.add_init_script(INIT)
        p.goto(APP + frm, wait_until='commit')
        p.wait_for_timeout(2500)
        p.evaluate('window.__reset()')
        link = p.locator(f'a[href="{to}"]:visible').first
        if not link.count():
            print('no link', frm, to)
            return
        link.click()
        p.wait_for_timeout(3000)
        d = p.evaluate(COLLECT)
        b.close()

    reqs = d['reqs']
    wall = max((r['s'] + r['d']) for r in reqs) if reqs else 0
    total = sum(r['d'] for r in reqs)
    print(f"\n=== {frm} → {to} ===")
    print(f"בקשות: {len(reqs)} | סכום משכים: {total}ms | מסלול המתנה בפועל: {wall}ms "
          f"| מקביליות: {round(total / wall, 1) if wall else 0}x")
    print(f"תנועות DOM: {d['mutCount']} | ראשונה ב-{d['firstMut']}ms | התייצבות ב-{d['lastMut']}ms")
    waves = sorted(d['buckets'].items(), key=lambda x: -x[1])[:5]
    print("הגלים הגדולים (חלון 100ms):", ', '.join(f"{k}-{int(k)+100}ms:{v}" for k, v in waves))
    print("הבקשות האחרונות שמסתיימות:")
    for r in sorted(reqs, key=lambda x: -(x['s'] + x['d']))[:6]:
        print(f"   סיום {r['s'] + r['d']:>5}ms | התחלה {r['s']:>5}ms | {r['d']:>5}ms | {r['u']}")


if __name__ == '__main__':
    frm = sys.argv[1] if len(sys.argv) > 1 else '/soldiers'
    to = sys.argv[2] if len(sys.argv) > 2 else '/dashboard'
    run(frm, to)
