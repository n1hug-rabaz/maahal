#!/usr/bin/python3
"""שער נגישות לתוכן הלומדות — כל תמונה חייבת טקסט חלופי.

הטיפוסים אוכפים את זה בקומפילציה, אבל תוכן יכול להיכתב גם ב-JSON או
במחרוזת. הבדיקה כאן היא הרשת האחרונה: סורקת את קבצי התוכן ומוודאת שלכל
`image:` יש `imageAlt:` באותו אובייקט, ושלא נוסף `<img>` בלי `alt`.

הרצה: /usr/bin/python3 tests/e2e/verify_content_a11y.py
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONTENT = sorted((ROOT / 'lib' / 'learning').glob('*.ts'))
CODE_DIRS = [ROOT / 'components', ROOT / 'app', ROOT / 'lib']

failures = []


def check(cond: bool, msg: str) -> None:
    if not cond:
        failures.append(msg)


def scan_content(path: Path) -> None:
    text = path.read_text(encoding='utf-8')
    # כל אובייקט תוכן מסתיים ב-}, — בודקים חלון של 8 שורות אחרי image:
    # רק ערך מחרוזת — `image: string` הוא הצהרת טיפוס, לא תוכן
    for m in re.finditer(r'\bimage:\s*[\'"`]', text):
        window = text[m.start(): m.start() + 500]
        if not re.search(r'\bimageAlt:\s*[\'"`][^\'"`]+[\'"`]', window):
            line = text[: m.start()].count('\n') + 1
            failures.append(f'{path.name}:{line} — תמונה בלי imageAlt')


def scan_img_tags(path: Path) -> None:
    text = path.read_text(encoding='utf-8')
    for m in re.finditer(r'<img\b[^>]*>', text, re.S):
        tag = m.group(0)
        line = text[: m.start()].count('\n') + 1
        check('alt=' in tag, f'{path.name}:{line} — <img> בלי alt')


def main() -> int:
    for path in CONTENT:
        scan_content(path)

    for base in CODE_DIRS:
        for path in base.rglob('*'):
            if path.suffix in ('.tsx', '.ts') and path.is_file():
                scan_img_tags(path)

    if failures:
        print(f'נכשלו {len(failures)} בדיקות:')
        for f in failures:
            print('  ✗', f)
        return 1

    print(f'בדיקות תוכן נגיש עברו ({len(CONTENT)} קבצי תוכן)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
