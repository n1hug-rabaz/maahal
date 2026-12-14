"""שער זהות גרסה: המזהה שצרוב בחבילה חייב להיות זהה למזהה ש-/api/version מדווח.

למה זה קיים: כשהבנייה עברה ל-GitHub Actions, `VERCEL_GIT_COMMIT_SHA` לא היה קיים
בזמן הבנייה, ולכן החבילה קיבלה `dev` בעוד השרת דיווח SHA אמיתי. התוצאה:
"גרסה חדשה זמינה" בכל פתיחה, ואחרי לחיצה — "העדכון לא הושלם" ללא מוצא.

הבדיקה עובדת על הפריסה החיה: שולפת את מזהי הקבצים ממסך הכניסה, מורידה אותם,
ומשווה את המזהה שצרוב בהם למזהה שהשרת מחזיר. אין כאן הנחות על סביבה.

שימוש:  python3 tests/e2e/verify_build_id.py [https://maalx.vercel.app]
"""
import json
import re
import sys
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'https://maalx.vercel.app').rstrip('/')
ok = True


def check(label, cond, detail=''):
    global ok
    print(('  ✓ ' if cond else '  ✗ FAIL ') + label + ('' if cond else '  -> ' + str(detail)))
    if not cond:
        ok = False


def get(url, binary=False):
    req = urllib.request.Request(url, headers={'Cache-Control': 'no-cache'})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = r.read()
    return data if binary else data.decode('utf-8', 'replace')


def main():
    version = json.loads(get(f'{BASE}/api/version'))
    build_id = version.get('id')
    check('השרת מדווח מזהה גרסה', bool(build_id), version)

    html = get(f'{BASE}/login')
    chunks = sorted(set(re.findall(r'/_next/static/chunks/[^\"]+\.js', html)))
    check('נמצאו קובצי חבילה בעמוד הכניסה', len(chunks) > 0, len(chunks))

    notice_chunk = None
    for path in chunks:
        body = get(f'{BASE}{path}')
        if 'maal-updated-to' in body:
            notice_chunk = (path, body)
            break

    check('נמצא הקובץ שמריץ את הודעת העדכון', notice_chunk is not None, chunks)
    if not notice_chunk:
        print('\nתוצאה: FAIL')
        return 1

    path, body = notice_chunk
    print(f'    קובץ: {path} ({len(body)} בתים)')

    if build_id:
        check('המזהה הצרוב בחבילה זהה למזהה שהשרת מדווח',
              build_id in body, 'המזהה מהשרת לא נמצא בחבילה')
    # הבקרה: החבילה לא משווה למחרוזת 'dev' — זה הסימן לפריסה בלי SHA
    check('אין בחבילה השוואה למזהה dev', '"dev"===' not in body and "\"dev\" ===" not in body)

    print('\nתוצאה:', 'PASS' if ok else 'FAIL')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
