#!/usr/bin/python3
"""מריץ רק את בדיקות ה-E2E שהשינוי נוגע בהן.

הכלל: בדיקה שנגעה בקוד שלה — רצה. בדיקה שלא נגעה — לא. הרצה חוזרת של
סוויטה שלא השתנתה מבזבזת זמן ובודקת משהו שכבר אושר.

שימוש:
    python3 tests/e2e/run_relevant.py            # לפי השינוי המקומי/האחרון
    python3 tests/e2e/run_relevant.py --all      # הכול, במכוון
    python3 tests/e2e/run_relevant.py --files app/x.tsx components/y.tsx
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# מה כל סוויטה מכסה — לפי נתיבים או מילות מפתח בנתיב
SUITES = {
    'verify_notifications.py': ['notification', 'push', 'password_reset', 'reminder'],
    'verify_dashboards.py': ['dashboard/', 'components/dashboard/', 'permissions.ts', 'LiveTrainingBanner'],
    'verify_training_approval.py': ['training', 'approval', 'assignment'],
    'verify_ui_approval.py': ['ApproveTrainingModal', 'TrainingRequestCard', 'TrainingsList'],
    'verify_permissions.py': ['permissions', 'middleware', 'roles'],
    'verify_officer_view.py': ['soldiers/', 'SoldierCard', 'officer'],
    'verify_instructor_view.py': ['instructor'],
    'verify_realtime.py': ['realtime', 'supabase/client'],
    'verify_pwa_update.py': ['sw.js', 'manifest', 'UpdateNotice', 'ServiceWorker'],
    'verify_mobile_nav.py': ['BottomNav', 'Sidebar', 'AppShell', 'layout.tsx'],
    'verify_login.py': ['login', 'auth'],
    'verify_efficiency_visibility.py': ['efficiency', 'roles.ts'],
    'verify_performance_budget.py': ['page.tsx', 'layout.tsx', 'lib/dashboard/', 'lib/soldiers/',
                                     'lib/learning/', 'next.config', 'Suspense'],
    'verify_privacy.py': ['privacy', 'terms', 'login', 'middleware', 'PrivacyGate', 'accept_privacy'],
    'verify_update_notice.py': ['UpdateNotice', 'api/version', 'sw.js', 'ServiceWorkerRegistrar', 'next.config'],
    'verify_content_a11y.py': ['lib/learning/', 'components/learning/', 'ModulePlayer'],
    'verify_compliance.py': ['next.config', 'privacy', 'terms', 'accessibility', 'middleware', 'supabase/migrations'],
}


def changed_files() -> list[str]:
    try:
        out = subprocess.run(['git', 'diff', '--name-only', 'HEAD~1', 'HEAD'],
                             cwd=ROOT, capture_output=True, text=True).stdout
        files = [f for f in out.splitlines() if f.strip()]
        if files:
            return files
    except Exception:
        pass
    out = subprocess.run(['git', 'status', '--porcelain'], cwd=ROOT,
                         capture_output=True, text=True).stdout
    return [line[3:] for line in out.splitlines() if line.strip()]


def relevant(files: list[str], suite: str) -> bool:
    keys = SUITES.get(suite, [])
    return any(k in f for f in files for k in keys)


def main() -> int:
    args = sys.argv[1:]
    existing = [p.name for p in (ROOT / 'tests/e2e').glob('verify_*.py')]

    if '--all' in args:
        to_run = sorted(existing)
        print('מריץ הכול (--all):', len(to_run), 'סוויטות')
    else:
        files = args[args.index('--files') + 1:] if '--files' in args else changed_files()
        if not files:
            print('אין שינויים לבדוק.')
            return 0
        to_run = [s for s in sorted(existing) if relevant(files, s)]
        print('קבצים שהשתנו:', len(files))
        for f in files:
            print('  ·', f)
        print('\nסוויטות רלוונטיות:', len(to_run))
        for s in to_run:
            print('  →', s)
        if not to_run:
            print('\nאין סוויטה שמכסה את השינוי — אין מה להריץ.')
            return 0

    failed = []
    for s in to_run:
        print(f'\n===== {s} =====')
        r = subprocess.run([sys.executable, str(ROOT / 'tests/e2e' / s)], cwd=ROOT)
        if r.returncode != 0:
            failed.append(s)

    print('\n' + '=' * 50)
    if failed:
        print('נכשלו:', ', '.join(failed))
        return 1
    print(f'עברו: {len(to_run)} סוויטות')
    return 0


if __name__ == '__main__':
    sys.exit(main())
