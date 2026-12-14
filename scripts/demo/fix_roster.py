import json, urllib.request, sys, datetime
sys.path.insert(0, '/home/david/maal/tests/e2e')
from _session import BASE, SERVICE

H = {'apikey': SERVICE, 'Authorization': 'Bearer ' + SERVICE,
     'Content-Type': 'application/json', 'Prefer': 'return=minimal'}
HJ = {**H, 'Prefer': 'return=representation'}


def call(m, p, b=None, rep=False):
    r = urllib.request.Request(BASE + p, data=json.dumps(b).encode() if b is not None else None,
                               headers=HJ if rep else H, method=m)
    try:
        raw = urllib.request.urlopen(r, timeout=60).read().decode()
        return json.loads(raw) if raw.strip() else True
    except Exception as e:
        print('  !', str(e)[:120])
        return None


def get(p):
    return json.loads(urllib.request.urlopen(urllib.request.Request(BASE + '/rest/v1/' + p, headers=H), timeout=60).read())


def uid(pid):
    return get('users?personal_id=eq.' + pid + '&select=id')[0]['id']


# שלום כהן — רב״ט, חונך יס״ר וזו״ק, חייל במגמה
s = uid('9545328')
call('PATCH', '/rest/v1/users?id=eq.' + s,
     {'military_rank': 'רב״ט', 'role': 'instructor', 'military_role': "חונך יס''ר וזו״ק"})

# רועי שמעון — משתמש רגיל, לא חייל במגמה
r = uid('1306562')
call('PATCH', '/rest/v1/users?id=eq.' + r, {'military_rank': 'טוראי', 'role': 'user', 'military_role': ''})
call('DELETE', '/rest/v1/soldiers?user_id=eq.' + r)

# מפקד המגמה — חזרה לרשומת החיילים
c = uid('1977107')
if not get('soldiers?user_id=eq.' + c + '&select=id'):
    call('POST', '/rest/v1/soldiers', {'user_id': c, 'rank': 'רב סרן', 'commander_id': None})
else:
    call('PATCH', '/rest/v1/soldiers?user_id=eq.' + c, {'rank': 'רב סרן'})

# שלום — שורת soldiers עם דרגה
if not get('soldiers?user_id=eq.' + s + '&select=id'):
    call('POST', '/rest/v1/soldiers', {'user_id': s, 'rank': 'רב״ט', 'commander_id': None})
else:
    call('PATCH', '/rest/v1/soldiers?user_id=eq.' + s, {'rank': 'רב״ט'})

# אימון חי — יחידה 5102 עד 12:00
now = datetime.datetime.now()
today = now.date().isoformat()
start = (now - datetime.timedelta(minutes=45)).strftime('%H:%M')
live = get('training_requests?status=eq.approved&completed_at=is.null&select=id,request_data')
upd = 0
for x in live:
    d = x['request_data'] or {}
    ts = d.get('times') or []
    if any(t.get('date') == today for t in ts):
        d['unitCode'] = '5102'
        d['times'] = [{'date': today, 'startTime': start, 'endTime': '12:00'}]
        call('PATCH', '/rest/v1/training_requests?id=eq.' + x['id'], {'request_data': d})
        upd += 1
print('✓ אימונים חיים עודכנו:', upd)

print('\nרשומת חיילים:')
us = {u['id']: u for u in get('users?select=id,full_name,role,military_rank,military_role')}
for x in get('soldiers?select=rank,user_id'):
    u = us[x['user_id']]
    print('  %-8s %-16s %-11s %s' % (x['rank'], u['full_name'], u['role'], u['military_role'] or '—'))
print('  סה"כ:', len(get('soldiers?select=id')))
