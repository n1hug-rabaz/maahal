"""עוזר התחברות לבדיקות E2E.

למה זה קיים: כל בדיקה יצרה קישור התחברות חדש לכל תפקיד בכל הרצה, ולפעמים
Supabase החזיר תשובה בלי טוקן (הגבלת קצב) — ואז הבדיקה נפלה מסיבה שאינה
קשורה למערכת. כאן שומרים את ההתחברות בקובץ זמני ומשתמשים בה כל עוד היא
בתוקף, ואם בכל זאת אין טוקן — מנסים שוב עם המתנה.

שימוש:
    from _session import session_for, api
"""

import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path('/tmp/maal_e2e_sessions.json')
TOKEN_TTL = 45 * 60          # טוקן תקף לשעה — מרעננים לפני שפג


def env() -> dict:
    out = {}
    for line in (ROOT / '.env.local').read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if '=' in line and not line.startswith('#'):
            k, v = line.split('=', 1)
            out[k] = v.strip().strip('"')
    return out


E = env()
BASE = E['NEXT_PUBLIC_SUPABASE_URL'].rstrip('/')
ANON = E['NEXT_PUBLIC_SUPABASE_ANON_KEY']
SERVICE = E['SUPABASE_SERVICE_ROLE_KEY']
COOKIE_NAME = f"sb-{BASE.split('//')[1].split('.')[0]}-auth-token"


def api(path: str, payload=None, key: str = None, method: str = None):
    """קריאה ל-REST או ל-Auth. מחזיר dict/list, או dict עם HTTP_ERROR."""
    headers = {
        'apikey': key or service_key(),
        'Authorization': f'Bearer {key or service_key()}',
        'Content-Type': 'application/json',
    }
    req = urllib.request.Request(
        BASE + path,
        data=json.dumps(payload).encode() if payload is not None else None,
        headers=headers,
        method=method or ('POST' if payload is not None else 'GET'),
    )
    try:
        raw = urllib.request.urlopen(req, timeout=30).read().decode()
    except urllib.error.HTTPError as e:
        return {'HTTP_ERROR': e.code, 'body': e.read().decode()[:200]}
    return json.loads(raw) if raw.strip() else None


def service_key() -> str:
    return SERVICE


def _load_cache() -> dict:
    try:
        return json.loads(CACHE.read_text())
    except Exception:
        return {}


def _save_cache(data: dict) -> None:
    try:
        CACHE.write_text(json.dumps(data))
    except Exception:
        pass


def session_object(personal_id: str) -> dict:
    """מחזיר את הסשן המלא (טוקנים + משתמש) עבור מספר אישי, עם שמירה במטמון."""
    cache = _load_cache()
    hit = cache.get(personal_id)
    if hit and time.time() - hit['at'] < TOKEN_TTL:
        # בודקים גם את תוקף הטוקן עצמו, לא רק את גיל הרשומה במטמון:
        # רשומה טרייה עם טוקן שפג נראית תקינה אבל הדפדפן יזרוק ל-/login
        expires_at = hit['session'].get('expires_at')
        if not expires_at or time.time() < expires_at - 120:
            return hit['session']
        cache.pop(personal_id, None)
        _save_cache(cache)

    for attempt in range(3):
        link = api('/auth/v1/admin/generate_link',
                   {'type': 'magiclink', 'email': f'{personal_id}@maal.com'})
        if isinstance(link, dict) and 'hashed_token' in link:
            sess = api('/auth/v1/verify',
                       {'type': 'magiclink', 'token_hash': link['hashed_token']})
            if isinstance(sess, dict) and 'access_token' in sess:
                keep = ('access_token', 'token_type', 'expires_in', 'expires_at', 'refresh_token')
                session = {k: sess[k] for k in keep if k in sess}
                session['user'] = sess['user']
                cache[personal_id] = {'session': session, 'at': time.time()}
                _save_cache(cache)
                return session
        time.sleep(2 * (attempt + 1))
    print(f'  ✗ לא הצלחתי להתחבר כ-{personal_id} (הגבלת קצב של Supabase?)')
    sys.exit(1)


def session_for(personal_id: str) -> tuple[str, str]:
    """מחזיר (access_token, user_id)."""
    session = session_object(personal_id)
    return session['access_token'], session['user']['id']


def cookie_for(personal_id: str) -> str:
    """עוגיית ההתחברות לדפדפן, בפורמט של Supabase."""
    import base64
    session = session_object(personal_id)
    return 'base64-' + base64.urlsafe_b64encode(json.dumps(session).encode()).decode()
