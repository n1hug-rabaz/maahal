#!/usr/bin/python3
"""עשרה משתמשי הדגמה עם נתונים מלאים לכל המערכת.

חמישה עשר חודשי אימונים אחורה, חודשיים קדימה, לומדות ומבחנים,
משובים, דירוגים ואיפוסי סיסמה. כולם בסיסמה 12345678.
"""
import json
import random
import urllib.error
import urllib.request
import sys
import datetime

sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import BASE, SERVICE  # noqa: E402

random.seed(1810)
H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE,
     'Content-Type': 'application/json', 'Prefer': 'return=minimal'}
HJ = {**H, 'Prefer': 'return=representation'}
PASSWORD = '12345678'


def call(method, path, body=None, rep=False):
    r = urllib.request.Request(BASE + path,
                               data=json.dumps(body).encode() if body is not None else None,
                               headers=HJ if rep else H, method=method)
    try:
        raw = urllib.request.urlopen(r, timeout=90).read().decode()
        return json.loads(raw) if raw.strip() else True
    except urllib.error.HTTPError as e:
        print('  !', method, path[:40], e.code, e.read().decode()[:140])
        return None


def get(path):
    return json.loads(urllib.request.urlopen(
        urllib.request.Request(BASE + '/rest/v1/' + path, headers=H), timeout=90).read())


# ── 10 הדגמה ────────────────────────────────────────────────────
DEMO = [
    ('9000011', 'אורן שלו',      'טוראי', 'פלס״ם 2201', 'מחנה דרום'),
    ('9000018', 'מיכאל ברק',     'רב״ט',  'פלס״ם 3105', 'מחנה צפון'),
    ('9000025', 'עידן רוזנברג',  'סמל',   'גדוד 4471',  'בה״ד 1'),
    ('9000032', 'שי אלמוג',      'טוראי', 'גדוד 5102',  'מחנה מרכז'),
    ('9000039', 'נדב שפירא',     'רב״ט',  'פלס״ם 6620', 'מחנה תל השומר'),
    ('9000046', 'ליאור דגן',     'טוראי', 'גדוד 7731',  'מחנה עופר'),
    ('9000053', 'תומר אשכנזי',   'סמל',   'פלס״ם 8810', 'מחנה ניצנים'),
    ('9000060', 'איתי פלד',      'טוראי', 'גדוד 9925',  'מחנה דרום'),
    ('9000067', 'רועי נחום',     'רב״ט',  'פלס״ם 1147', 'מחנה צפון'),
]

print('[1] משתמשים')
ids = {}
for pid, name, rank, unit, base in DEMO:
    payload = {'email': f'{pid}@maal.com', 'password': PASSWORD, 'email_confirm': True,
               'user_metadata': {'full_name': name}}
    r = urllib.request.Request(BASE + '/auth/v1/admin/users',
                               data=json.dumps(payload).encode(), headers=H, method='POST')
    try:
        u = json.loads(urllib.request.urlopen(r, timeout=60).read())
        ids[pid] = u['id']
    except urllib.error.HTTPError as e:
        print('  ! auth', pid, e.code)
        continue
    call('POST', '/rest/v1/users?on_conflict=id', {
        'id': u['id'], 'email': f'{pid}@maal.com', 'full_name': name, 'role': 'user',
        'personal_id': pid, 'phone': '05' + str(random.randint(10000000, 59999999)),
        'military_rank': rank, 'military_role': '', 'unit_symbol': unit, 'base_name': base,
        'must_change_password': False})

# רועי שמעון מצטרף — סה"כ עשרה
roi = get('users?personal_id=eq.1306562&select=id,full_name')[0]
ids['1306562'] = roi['id']
call('PATCH', '/rest/v1/users?id=eq.' + roi['id'],
     {'military_rank': 'טוראי', 'military_role': '', 'unit_symbol': 'פלס״ם 3105',
      'base_name': 'מחנה צפון', 'must_change_password': False})
print('  סה"כ משתמשי הדגמה:', len(ids))

profiles = {u['id']: u for u in get('users?select=id,personal_id,full_name,unit_symbol,base_name')}
deciders = [u['id'] for u in get('users?select=id,role&role=in.(division_admin,super_admin)')]
staff = get('users?select=id,role&role=in.(admin,instructor)')
officers = [s['id'] for s in staff if s['role'] == 'admin']
instructors = [s['id'] for s in staff if s['role'] == 'instructor']
print('  קצינים:', len(officers), '| חונכים:', len(instructors))

# ── אימונים ────────────────────────────────────────────────────
print('[2] אימונים — 15 חודש אחורה, 2 קדימה')
TODAY = datetime.date.today()
ZONES = ['south', 'north', 'center', 'home']
LOCS = ['field', 'simulator', 'base', 'classroom', 'urban', 'shooting']
TRAINING_IDS = [1, 2, 3, 4, 5, 6]
requests, meta = [], []

for pid, uid in ids.items():
    p = profiles[uid]
    for i in range(13):
        offset = random.randint(-540, 60)
        d = TODAY + datetime.timedelta(days=offset)
        created = datetime.datetime.combine(d - datetime.timedelta(days=random.randint(4, 18)),
                                           datetime.time(random.randint(8, 15), 0))
        # בקשה לא יכולה להיווצר בעתיד — גם אם האימון עצמו עתידי
        created = min(created, datetime.datetime.now() - datetime.timedelta(hours=2))
        slots = []
        for k in range(random.choice([1, 1, 2])):
            start = random.choice(['07:00', '08:00', '09:00', '13:00'])
            end = f'{int(start[:2]) + random.choice([3, 4, 5]):02d}:00'
            slots.append({'date': (d + datetime.timedelta(days=k)).isoformat(),
                          'startTime': start, 'endTime': end})
        if offset > 10:
            status = 'pending'
        elif offset > 0:
            status = random.choices(['approved', 'pending'], [5, 1])[0]
        else:
            status = random.choices(['approved', 'rejected'], [9, 1])[0]

        commanders = random.randint(1, 3)
        soldiers = random.randint(8, 40)
        data = {
            'zone': random.choice(ZONES),
            'locationType': random.choice(LOCS),
            'locationOther': '',
            'unitCode': p['unit_symbol'] or '2201',
            'commanderName': p['full_name'],
            'commanderRole': 'מפקד כוח',
            'phone': '05' + str(random.randint(10000000, 59999999)),
            'contactPerson': {'name': p['full_name'], 'phone': '05' + str(random.randint(10000000, 59999999))},
            'forceSize': {'commanders': commanders, 'soldiers': soldiers,
                          'commandersCustom': 0, 'soldiersCustom': 0},
            'needsFood': random.choice([True, False]),
            'needsSleep': random.choice([True, False]),
            'trainingIds': random.sample(TRAINING_IDS, k=random.choice([1, 1, 2])),
            'times': slots,
            'notes': random.choice(['', '', 'אימון יס״ר', 'תרגול סד״פ', 'הכשרת מפקדים']),
            'additionalRequirements': random.choice(['', '', 'נדרש סימולטור']),
        }
        completed = status == 'approved' and offset < -1
        closed = completed and random.random() < 0.85
        requests.append({
            'user_id': uid, 'status': status, 'request_data': data,
            'created_at': created.isoformat(), 'submitted_at': created.isoformat(),
            'reviewed_at': (created + datetime.timedelta(hours=random.randint(2, 30))).isoformat() if status != 'pending' else None,
            'decided_at': (created + datetime.timedelta(hours=random.randint(2, 30))).isoformat() if status != 'pending' else None,
            'completed_at': (datetime.datetime.now() - datetime.timedelta(days=abs(offset))).isoformat() if completed else None,
            'closed_at': (datetime.datetime.now() - datetime.timedelta(days=max(0, abs(offset) - 1))).isoformat() if closed else None,
            'decided_by': random.choice(deciders) if status != 'pending' else None,
            'rejection_reason': random.choice(['אין זמינות מדריכים', 'תאריך לא מתאים למגמה']) if status == 'rejected' else None,
        })

saved = call('POST', '/rest/v1/training_requests', requests, rep=True) or []
print('  בקשות:', len(saved))

print('[3] שיבוצים ומשובים')
assign, feedback = [], []
for r in saved:
    if r['status'] != 'approved':
        continue
    off = random.choice(officers)
    team = random.sample(instructors, k=random.choice([1, 2]))
    officer_leads = random.random() < 0.3
    lead = off if officer_leads else team[0]
    at = r.get('decided_at') or r['created_at']
    assign.append({'request_id': r['id'], 'user_id': off, 'assignment_role': 'officer',
                   'is_lead_instructor': officer_leads, 'created_at': at})
    for t in team:
        assign.append({'request_id': r['id'], 'user_id': t, 'assignment_role': 'instructor',
                       'is_lead_instructor': (not officer_leads and t == lead), 'created_at': at})
    if r.get('closed_at'):
        sc = lambda: random.choices([5, 4, 3], weights=[52, 36, 12])[0]
        feedback.append({'request_id': r['id'], 'user_id': r['user_id'],
                         'clarity': sc(), 'realism': sc(), 'tools': sc(),
                         'instructor_score': sc(), 'readiness': sc(), 'officer_score': sc(), 'envelope': sc(),
                         'keep': random.choice(['החונך היה מקצועי', 'תרגול מעשי מדויק', 'יחס אישי', None]),
                         'improve': random.choice(['יותר זמן תרגול', 'ציוד חסר', 'להתחיל בזמן', None])})

if assign:
    call('POST', '/rest/v1/training_assignments', assign)
if feedback:
    call('POST', '/rest/v1/training_feedback', feedback)
print('  שיבוצים:', len(assign), '| משובים:', len(feedback))

# ── לומדות ────────────────────────────────────────────────────
print('[4] לומדות ומבחנים')
progress, enroll, exams = [], [], []
for pid, uid in ids.items():
    start = datetime.datetime.now() - datetime.timedelta(days=random.randint(20, 430))
    done = list(range(1, 9)) if random.random() < 0.7 else random.sample(range(1, 9), k=random.randint(3, 7))
    for idx, unit in enumerate(sorted(done)):
        t0 = start + datetime.timedelta(days=idx, minutes=random.randint(0, 600))
        progress.append({'user_id': uid, 'module_key': 'sadap', 'unit_id': unit,
                         'started_at': t0.isoformat(),
                         'completed_at': (t0 + datetime.timedelta(minutes=random.randint(6, 18))).isoformat(),
                         'last_unit_id': unit, 'last_screen_idx': random.randint(1, 14)})
    completed = len(done) == 8
    enroll.append({'user_id': uid, 'module_key': 'sadap', 'started_at': start.isoformat(),
                   'last_seen_at': (start + datetime.timedelta(days=len(done))).isoformat(),
                   'last_unit_id': max(done), 'last_screen_idx': random.randint(1, 14),
                   'status': 'completed' if completed else 'in_progress',
                   'completed_at': (start + datetime.timedelta(days=len(done) + 1)).isoformat() if completed else None})
    if completed:
        score = random.choices([100, 95, 90, 85, 80], weights=[14, 30, 30, 18, 8])[0]
        exams.append({'user_id': uid, 'module_key': 'sadap', 'score': score, 'passed': score >= 80,
                      'taken_at': (start + datetime.timedelta(days=12)).isoformat()})

if progress:
    call('POST', '/rest/v1/learning_progress', progress)
if enroll:
    call('POST', '/rest/v1/learning_enrollments', enroll)
if exams:
    call('POST', '/rest/v1/exam_attempts', exams)
print('  התקדמות:', len(progress), '| רישומים:', len(enroll), '| מבחנים:', len(exams))

# ── דירוג הלומדה ──────────────────────────────────────────────
print('[4.5] דירוגי לומדה')
ratings = [{'user_id': uid, 'module_key': 'sadap',
            'rating': random.choices([5, 4, 3], weights=[62, 30, 8])[0]} for uid in ids.values()]
if ratings:
    call('POST', '/rest/v1/learning_feedback?on_conflict=user_id,module_key', ratings)
print('  דירוגים:', len(ratings))

# ── איפוסי סיסמה ──────────────────────────────────────────────
print('[5] איפוסי סיסמה')
admins = [a['id'] for a in get('users?select=id,role&role=in.(division_admin,super_admin)')]
resets = []
for pid, uid in ids.items():
    for status in random.sample(['pending', 'done', 'rejected'], k=random.choice([1, 2])):
        created = datetime.datetime.now() - datetime.timedelta(days=random.randint(3, 420))
        handled = created + datetime.timedelta(hours=random.randint(1, 20)) if status != 'pending' else None
        resets.append({'user_id': uid, 'phone': '05' + str(random.randint(10000000, 59999999)),
                       'personal_code': pid, 'status': status,
                       'note': random.choice(['שכחתי סיסמה', 'לא מצליח להתחבר', '']),
                       'created_at': created.isoformat(),
                       'handled_by': random.choice(admins) if handled else None,
                       'handled_at': handled.isoformat() if handled else None})
if resets:
    call('POST', '/rest/v1/password_reset_requests', resets)
print('  בקשות איפוס:', len(resets))

# ── התראות למשתמשי הדגמה בלבד (אין להם מכשירים — אין דחיפה) ──
print('[6] התראות')
notes = []
for r in saved[:80]:
    notes.append({'user_id': r['user_id'],
                  'type': 'training_approved' if r['status'] == 'approved' else 'training_created',
                  'request_id': r['id'],
                  'title': 'האימון שלך אושר' if r['status'] == 'approved' else 'הבקשה נקלטה',
                  'body': 'פרטי האימון עודכנו במערכת',
                  'data': {'request_id': r['id']},
                  'read_at': None if random.random() < 0.4 else datetime.datetime.now().isoformat()})
if notes:
    call('POST', '/rest/v1/notifications', notes)
print('  התראות:', len(notes))

print('\n[סיכום]')
for t, k in (('users', 'id'), ('training_requests', 'id'), ('training_assignments', 'id'),
              ('training_feedback', 'id'), ('learning_progress', 'id'),
              ('learning_enrollments', 'user_id'), ('exam_attempts', 'user_id'),
              ('password_reset_requests', 'id'), ('notifications', 'id')):
    print(f'  {t:<26}', len(get(f'/rest/v1/{t}?select={k}')))
