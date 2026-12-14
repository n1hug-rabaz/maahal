#!/usr/bin/python3
"""בונה דמו מלא ל-MAAL: ניקוי נתונים תפעוליים, 100 משתמשים חדשים,
אימונים מ-12 חודש אחורה עד חודשיים קדימה, משובים, לומדות והתראות."""
import json, random, urllib.request, urllib.error, datetime, sys, time
sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import BASE, SERVICE

H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE,
     'Content-Type': 'application/json', 'Prefer': 'return=minimal'}
HJ = {**H, 'Prefer': 'return=representation'}
random.seed(20261018)

def call(method, path, body=None, js=True):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(BASE + path, data=data, headers=H if not js else HJ, method=method)
    try:
        raw = urllib.request.urlopen(r, timeout=60).read().decode()
        return json.loads(raw) if raw.strip() else None
    except urllib.error.HTTPError as e:
        msg = e.read().decode()[:300]
        print(f'  ! {method} {path[:50]} -> {e.code} {msg}')
        return None

# ── 1. ניקוי ────────────────────────────────────────────────────
print('[1] ניקוי')
for t in ('notifications', 'training_feedback', 'training_assignments',
          'training_requests', 'learning_progress', 'learning_enrollments',
          'password_reset_requests'):
    call('DELETE', f'/rest/v1/{t}?id=not.is.null' if t != 'learning_enrollments' else f'/rest/v1/{t}?user_id=not.is.null')
print('  ✓ נוקה')

# ── 2. משתמשים חדשים ──────────────────────────────────────────
print('[2] 100 משתמשים')
FIRST = ['יוסי','דני','אבי','איתי','נועם','עומר','רון','שי','אור','טל','גיא','אסף','ליאור','עידו','נדב','אלעד','בר','יובל','שחר','אורי','מתן','תומר','איתן','אלון','רן','עמית','גל','ניר','אוהד','יניב']
LAST = ['כהן','לוי','מזרחי','פרץ','ביטון','דהן','אברהם','פרידמן','שפירא','גולן','אוחיון','אזולאי','רוזן','ברוך','סגל','טולדנו','נחום','קפלן','אלמוג','שרון','בר-לב','אשכנזי','הראל','זיו','פלד','גרין','מלכה','סולומון','בן-דוד','אמסלם']
OFFICER_RANK = ['סרן', 'סגן', 'רס״ן']
INSTR_RANK = ['סמ״ר', 'רס״ב', 'סמל ראשון', 'סמל']
USER_RANK = ['טוראי', 'רב״ט', 'סמל']
UNIT = 'המרכז לאימונים לוגיסטיים'

created = []
for i in range(100):
    pid = str(9000000 + i * 7)
    name = f'{random.choice(FIRST)} {random.choice(LAST)}'
    if i < 4:
        role, rank = 'admin', random.choice(OFFICER_RANK)
        mrole = 'קצין הדרכה'
    elif i < 84:
        role, rank = 'instructor', random.choice(INSTR_RANK)
        mrole = random.choice(['חונך יס״ר', 'חונך זו״ק', 'חונך סד״פ', 'חונך נוהל קרב'])
    else:
        role, rank = 'user', random.choice(USER_RANK)
        mrole = ''
    body = {'email': f'{pid}@maal.com', 'password': '12345678', 'email_confirm': True,
            'user_metadata': {'full_name': name}}
    r = urllib.request.Request(BASE + '/auth/v1/admin/users', data=json.dumps(body).encode(),
                               headers=H, method='POST')
    try:
        u = json.loads(urllib.request.urlopen(r, timeout=40).read())
        created.append({'id': u['id'], 'email': f'{pid}@maal.com', 'full_name': name,
                        'role': role, 'personal_id': pid, 'phone': '05' + str(random.randint(10000000, 59999999)),
                        'military_rank': rank, 'military_role': mrole, 'unit_symbol': UNIT,
                        'base_name': 'מחנה דרום'})
    except urllib.error.HTTPError as e:
        print('  ! auth', e.code, e.read().decode()[:80])
if created:
    call('POST', '/rest/v1/users?on_conflict=id', created)
    print(f'  ✓ {len(created)} משתמשים')

allu = call('GET', '/rest/v1/users?select=id,role,personal_id,full_name,military_role') or []
officers = [u['id'] for u in allu if u['role'] == 'admin']
instrs = [u['id'] for u in allu if u['role'] == 'instructor']
plain = [u['id'] for u in allu if u['role'] == 'user']
print(f'  סגל: {len(officers)} קצינים · {len(instrs)} חונכים · {len(plain)} משתמשים')

# ── 3. רשומות soldiers ─────────────────────────────────────────
sold = []
seen = set()
for u in allu:
    if u['role'] in ('instructor', 'user') and u['id'] not in seen:
        seen.add(u['id'])
        sold.append({'user_id': u['id'], 'rank': 'סמ״ר' if u['role'] == 'instructor' else 'טוראי',
                     'commander_id': random.choice(officers) if officers else None})
if sold:
    call('POST', '/rest/v1/soldiers', sold)
print(f'  ✓ {len(sold)} רשומות חייל')

# ── 4. אימונים ─────────────────────────────────────────────────
print('[3] אימונים — 12 חודש אחורה, 2 קדימה')
today = datetime.date.today()
ZONES = ['south', 'north', 'center', 'home']
LOCS = ['field', 'simulator', 'base', 'classroom', 'urban']
UNITS = ['2201', '3105', '4471', '5102', '6620', '7731']

def slots(d):
    n = random.choice([1, 1, 2])
    out = []
    for k in range(n):
        dd = d + datetime.timedelta(days=k * 2)
        s = random.choice(['07:00', '08:00', '09:00', '13:00', '16:00'])
        e = f'{int(s[:2]) + random.choice([3, 4, 5]):02d}:00'
        out.append({'date': dd.isoformat(), 'startTime': s, 'endTime': e})
    return out

requests, feedback = [], []
for i in range(190):
    offset = random.randint(-365, 60)
    d = today + datetime.timedelta(days=offset)
    owner = random.choice(plain + instrs)
    if offset > 12:
        status = random.choices(['pending'], k=1)[0]
    elif offset > 0:
        status = random.choices(['approved', 'approved', 'pending'], k=1)[0]
    else:
        status = random.choices(['approved', 'approved', 'approved', 'rejected'], weights=[6, 2, 2, 1], k=1)[0]
    data = {'zone': random.choice(ZONES), 'locationType': random.choice(LOCS),
            'unitCode': random.choice(UNITS), 'requesterName': 'נגד ' + random.choice(LAST),
            'contactPhone': '05' + str(random.randint(10000000, 59999999)),
            'times': slots(d) if offset > 0 or offset < 12 else slots(d),
            'notes': random.choice(['', '', 'אימון קרב מגע', 'תרגול סד״פ', 'הכשרת חונכים חדשים'])}
    created_at = datetime.datetime.combine(d - datetime.timedelta(days=random.randint(3, 20)),
                                           datetime.time(9, 0)).isoformat()
    approved = status == 'approved'
    completed = approved and offset < -1
    closed = completed and random.random() < 0.78
    requests.append({
        'user_id': owner, 'status': status, 'request_data': data,
        'created_at': created_at, 'submitted_at': created_at,
        'decided_at': created_at if status != 'pending' else None,
        'completed_at': (datetime.datetime.now() - datetime.timedelta(days=abs(offset))).isoformat() if completed else None,
        'closed_at': (datetime.datetime.now() - datetime.timedelta(days=max(0, abs(offset) - 1))).isoformat() if closed else None,
        'rejection_reason': 'אין זמינות מדריכים בתאריך המבוקש' if status == 'rejected' else None,
    })

saved = call('POST', '/rest/v1/training_requests', requests) or []
print(f'  ✓ {len(saved)} בקשות')

# ── 5. שיבוצים ומשובים ────────────────────────────────────────
assign, fb_rows = [], []
for r in saved:
    if r['status'] != 'approved':
        continue
    off = random.choice(officers)
    team = random.sample(instrs, k=min(len(instrs), random.choice([1, 2, 3])))
    lead = random.choice(team) if team else None
    if random.random() < 0.18:
        lead = off
    assign.append({'request_id': r['id'], 'user_id': off, 'assignment_role': 'officer',
                   'is_lead_instructor': lead == off})
    for t in team:
        assign.append({'request_id': r['id'], 'user_id': t, 'assignment_role': 'instructor',
                       'is_lead_instructor': t == lead})
    if r.get('closed_at'):
        def sc():
            return random.choices([5, 4, 3, 2], weights=[45, 38, 13, 4], k=1)[0]
        fb_rows.append({'request_id': r['id'], 'user_id': r['user_id'],
                        'clarity': sc(), 'realism': sc(), 'tools': sc(),
                        'instructor_score': sc(), 'readiness': sc(),
                        'officer_score': sc(), 'envelope': sc(),
                        'keep': random.choice(['החונכים היו מקצועיים', 'תרגול מעשי מצוין', 'יחס אישי', None]),
                        'improve': random.choice(['יותר זמן תרגול', 'ציוד חסר', 'להתחיל בזמן', None])})
if assign:
    call('POST', '/rest/v1/training_assignments', assign)
    print(f'  ✓ {len(assign)} שיבוצים')
if fb_rows:
    call('POST', '/rest/v1/training_feedback', fb_rows)
    print(f'  ✓ {len(fb_rows)} משובים')

# ── 6. לומדות ─────────────────────────────────────────────────
print('[4] לומדות')
MODULES = ['sadap']
prog, enr, exam = [], [], []
for u in random.sample(allu, k=min(62, len(allu))):
    done = random.sample(range(1, 9), k=random.randint(1, 8))
    for unit in done:
        pass
    base = datetime.datetime.now() - datetime.timedelta(days=random.randint(5, 330))
    for idx in done:
        prog.append({'user_id': u['id'], 'module_key': 'sadap', 'unit_id': idx,
                     'started_at': (base + datetime.timedelta(minutes=idx * 9)).isoformat(),
                     'completed_at': (base + datetime.timedelta(minutes=idx * 9 + 6)).isoformat()})
    enr.append({'user_id': u['id'], 'module_key': 'sadap', 'started_at': base.isoformat(),
                'last_seen_at': (base + datetime.timedelta(days=random.randint(1, 20))).isoformat(),
                'last_unit_id': max(done), 'last_screen_idx': random.randint(1, 12),
                'status': 'completed' if len(done) == 8 else 'in_progress',
                'completed_at': (base + datetime.timedelta(days=random.randint(2, 25))).isoformat() if len(done) == 8 else None})
    if len(done) >= 6:
        exam.append({'user_id': u['id'], 'module_key': 'sadap',
                     'score': random.choices([100, 95, 90, 85, 80, 75, 60], weights=[8, 12, 18, 22, 20, 12, 8], k=1)[0],
                     'passed': True, 'attempts': random.choice([1, 1, 2]),
                     'created_at': (base + datetime.timedelta(days=30)).isoformat()})
if prog: call('POST', '/rest/v1/learning_progress', prog)
if enr: call('POST', '/rest/v1/learning_enrollments', enr)
if exam: call('POST', '/rest/v1/exam_attempts', exam)
print(f'  ✓ {len(prog)} התקדמות · {len(enr)} רישומים · {len(exam)} מבחנים')

# ── 7. התראות ─────────────────────────────────────────────────
print('[5] התראות')
notes = []
for r in saved[:150]:
    target = random.choice(officers) if officers else None
    if not target: break
    t = 'training_request' if r['status'] == 'pending' else 'training_approved'
    notes.append({'user_id': target, 'type': t, 'request_id': r['id'],
                  'title': 'בקשת אימון חדשה' if t == 'training_request' else 'אימון אושר',
                  'body': 'בקשה ממתינה להחלטה' if t == 'training_request' else 'האימון נכנס ללוח',
                  'data': {'request_id': r['id']},
                  'created_at': (datetime.datetime.now() - datetime.timedelta(hours=random.randint(1, 700))).isoformat(),
                  'read_at': None if random.random() < 0.45 else datetime.datetime.now().isoformat()})
if notes:
    call('POST', '/rest/v1/notifications', notes)
print(f'  ✓ {len(notes)} התראות')

# ── 7. איפוסי סיסמה ───────────────────────────────────────────
print('[6] איפוסי סיסמה')
resets = []
now_dt = datetime.datetime.now()
for status, count, span in (('pending', 3, 'h'), ('done', 7, 'd'), ('rejected', 2, 'd')):
    for _ in range(count):
        u = random.choice(plain)
        created = now_dt - (datetime.timedelta(hours=random.randint(1, 60)) if span == 'h'
                            else datetime.timedelta(days=random.randint(20, 340)))
        handled = created + datetime.timedelta(hours=random.randint(1, 26)) if status != 'pending' else None
        resets.append({'user_id': u, 'phone': '0500000000', 'personal_code': '9000000',
                       'status': status, 'note': random.choice(['שכחתי סיסמה', 'לא מצליח להתחבר', '']),
                       'created_at': created.isoformat(),
                       'handled_by': random.choice(officers) if status != 'pending' else None,
                       'handled_at': handled.isoformat() if handled else None})
if resets:
    call('POST', '/rest/v1/password_reset_requests', resets)
print(f'  ✓ {len(resets)} בקשות איפוס')

# ── סיכום ─────────────────────────────────────────────────────
print('\n[סיכום]')
for t in ('users', 'soldiers', 'training_requests', 'training_assignments',
          'training_feedback', 'learning_progress', 'learning_enrollments',
          'notifications'):
    try:
        d = call('GET', f'/rest/v1/{t}?select=id&limit=1') if t != 'learning_enrollments' else call('GET', f'/rest/v1/{t}?select=user_id&limit=1')
        full = call('GET', f'/rest/v1/{t}?select=*') if t not in ('users', 'notifications') else None
        n = len(full) if full is not None else '—'
        print(f'  {t}: {n}')
    except Exception as e:
        print(' ', t, e)
