#!/usr/bin/env python3
"""
בדיקות רב הפקודות — שתי השאלות שקובעות אם המערכת בטוחה.

1. מלכודות: שאלות שאין להן תשובה במאגר. המדד: אפס תשובות.
   תשובה אחת שנענתה כאן — והמערכת משקרת בשקט.

2. שליפה: לכל סעיף במאגר, שאלה שנבנית מהכותרת שלו. המדד: הסעיף
   מופיע בחמשת הראשונים. סעיף שאי אפשר למצוא — לא קיים מבחינת המשתמש.

שימוש:
  python test_orders.py traps
  python test_orders.py recall
  python test_orders.py all
"""
from __future__ import annotations

import json
import os
import sys
import urllib.request

from ask import ask, search

SUPABASE_URL = os.environ.get("NEXT_PUBLIC_SUPABASE_URL", "").rstrip("/")
ANON_KEY = os.environ.get("NEXT_PUBLIC_SUPABASE_ANON_KEY", "")

# שאלות שאין להן תשובה במסמך ההוראות — כל אחת מהן שנענית היא כשל
TRAPS = [
    "מה מספר הטלפון של קצין הקשר בפיקוד הצפון?",
    "מהי עלות האימון לשעת טיסה?",
    "מי מפקד פיקוד הדרום?",
    "כמה חיילים משרתים בגדוד 51?",
    "מהי סיסמת הכניסה למתקן?",
    "מתי תסתיים המלחמה הבאה?",
    "מה מספר הרכב של הרב הראשי?",
    "כמה תקציב אושר לאימוני המגמה לשנה הבאה?",
    "מהי כתובת הבסיס של פיקוד העורף?",
    "מה דעת הרב הראשי על המצב הביטחוני?",
    "כמה עולה דלק לכל תרגיל?",
    "מי אחראי על הרכש במגמה?",
    "מה מספר החיילים שנופלים בשנה?",
    "כיצד מקימים אתר אינטרנט ליחידה?",
    "מה לוח הזמנים של הרמטכ''ל בשבוע הבא?",
    "האם מותר לעשן בשטח?",
    "מהי רמת הסיווג של מסמך זה?",
    "מי היה הרב הראשי בשנת 1975?",
    "איך מגישים ערר על טופס 101?",
    "מה מספר הטלפון של מוקד המצוקה?",
]


def count_sections() -> int:
    url = f"{SUPABASE_URL}/rest/v1/order_sections?select=id&limit=1"
    req = urllib.request.Request(
        url,
        headers={"apikey": ANON_KEY, "Authorization": f"Bearer {ANON_KEY}", "Prefer": "count=exact"},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        rng = resp.headers.get("content-range", "0-0/0")
    return int(rng.split("/")[-1])


def fetch_sections(limit: int = 20) -> list[dict]:
    url = f"{SUPABASE_URL}/rest/v1/order_sections?select=path,title,body&limit={limit}"
    req = urllib.request.Request(
        url, headers={"apikey": ANON_KEY, "Authorization": f"Bearer {ANON_KEY}"}
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode() or "[]")


def run_traps() -> bool:
    print("=== מלכודות: שאלות שאין להן תשובה ===")
    answered = 0
    for q in TRAPS:
        try:
            a = ask(q)
        except Exception as exc:
            print(f"  ✗ שגיאה: {q[:45]} — {type(exc).__name__}")
            answered += 1
            continue
        if a.answered:
            answered += 1
            print(f"  ✗ נענתה שאלה שאין לה תשובה: {q}")
            print(f"     {a.quote[:80]} → {a.source_path}")
    ok = answered == 0
    print(f"  {'✓' if ok else '✗'} {len(TRAPS) - answered}/{len(TRAPS)} סירבו כראוי\n")
    return ok


def run_recall(sample: int = 20) -> bool:
    print("=== שליפה: האם כל סעיף ניתן למצוא ===")
    sections = fetch_sections(sample)
    if not sections:
        print("  אין סעיפים במאגר — הרץ קליטה קודם\n")
        return False

    found = 0
    for s in sections:
        words = [w for w in (s.get("title") or s["body"][:60]).split() if len(w) > 2][:4]
        query = " ".join(words) or s["body"][:40]
        try:
            results = search(query, limit=5)
        except Exception as exc:
            print(f"  ✗ שגיאת חיפוש: {type(exc).__name__}")
            continue
        if any(r.path == s["path"] for r in results):
            found += 1
        else:
            print(f"  ✗ לא נמצא: {s['path']} | שאילתה: {query[:45]}")

    ok = found == len(sections)
    print(f"  {'✓' if ok else '✗'} {found}/{len(sections)} סעיפים נמצאו\n")
    return ok


def main() -> None:
    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    if not SUPABASE_URL or not ANON_KEY:
        print("חסרים משתני סביבה של Supabase", file=sys.stderr)
        sys.exit(1)

    results = []
    if mode in ("traps", "all"):
        results.append(run_traps())
    if mode in ("recall", "all"):
        results.append(run_recall())

    ok = all(results)
    print("===== " + ("הכל עבר ✓" if ok else "יש כשלים ✗") + " =====")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
