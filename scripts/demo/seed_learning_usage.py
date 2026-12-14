#!/usr/bin/python3
"""נתוני הדגמה לשימוש בלומדות — לכל המשתמשים.

הנתונים סינתטיים בלבד (אין קשר לביצועים אמיתיים), ונועדו להצגה:
התקדמות בפרקים, רשומות השלמה וציוני מבחנים.

כלל בטיחות: לא נוגעים במשתמש שכבר יש לו נתוני לומדות — כדי לא לדרוס
נתונים אמיתיים. הסקריפט מדפיס מה דילג עליו.
"""
import json
import random
import sys
import urllib.request
from collections import Counter

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import BASE, SERVICE  # noqa: E402

H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE, 'Content-Type': 'application/json'}
MODULES = {'sadap': 8, 'nohal-krav': 9, 'srika': 10, 'yahalom': 4}
EXAM_SCORE = (80, 100)


def get(path):
    return json.loads(urllib.request.urlopen(urllib.request.Request(BASE + path, headers=H), timeout=60).read())


def insert(table, rows):
    if not rows:
        return 0
    req = urllib.request.Request(BASE + f'/rest/v1/{table}', data=json.dumps(rows).encode(), headers=H, method='POST')
    urllib.request.urlopen(req, timeout=120)
    return len(rows)


users = get('/rest/v1/users?select=id,full_name,role&limit=500')
existing = get('/rest/v1/learning_progress?select=user_id&limit=5000')
busy = {r['user_id'] for r in existing}

progress, enroll, attempts, skipped = [], [], [], 0

for u in users:
    if u['id'] in busy:
        skipped += 1
        continue
    rnd = random.Random(u['id'])
    done_modules = []
    added_any = False
    for mod, chapters in MODULES.items():
        roll = rnd.random()
        if roll < 0.55:            # השלים את הלומדה
            n = chapters
            done_modules.append(mod)
        elif roll < 0.80:          # באמצע
            n = rnd.randint(1, max(1, chapters - 1))
        else:                      # לא התחיל
            continue
        for unit in range(1, n + 1):
            progress.append({'user_id': u['id'], 'module_key': mod, 'unit_id': unit})
        added_any = True
        if n == chapters:
            enroll.append({'user_id': u['id'], 'module_key': mod, 'completed_at': '2026-10-01T08:00:00+00:00'})
            attempts.append({
                'user_id': u['id'], 'module_key': mod,
                'score': rnd.randint(*EXAM_SCORE), 'passed': True,
            })
    # לכל משתמש יהיה לפחות שימוש אחד — גם אם ההגרלה יצאה ריקה
    if not added_any:
        mod = rnd.choice(list(MODULES))
        for unit in range(1, rnd.randint(1, 3) + 1):
            progress.append({'user_id': u['id'], 'module_key': mod, 'unit_id': unit})

    # מי שהשלים את כל ארבע הלומדות — גם מבחן מסכם
    if len(done_modules) == len(MODULES):
        attempts.append({
            'user_id': u['id'], 'module_key': 'exam',
            'score': rnd.randint(90, 100), 'passed': True,
        })

print('משתמשים:', len(users), '| עם נתונים קיימים (דולגו):', skipped)
print('שורות התקדמות:', len(progress), '| רשומות השלמה:', len(enroll), '| ציונים:', len(attempts))

# הכנסה במנות
B = 400
for i in range(0, len(progress), B):
    insert('learning_progress', progress[i:i + B])
for i in range(0, len(enroll), B):
    insert('learning_enrollments', enroll[i:i + B])
for i in range(0, len(attempts), B):
    insert('exam_attempts', attempts[i:i + B])

print('הושלם.')
print('לפי מודול:', Counter(r['module_key'] for r in progress).most_common())
print('ציונים לפי מודול:', Counter(a['module_key'] for a in attempts).most_common())
