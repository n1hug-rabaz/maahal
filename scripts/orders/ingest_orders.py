#!/usr/bin/env python3
"""
קליטת הפקודות למאגר.

קורא את JSON הפרסור (הוראות + סעיפים עם נתיבים) וכותב אותו לשתי הטבלאות
ב-Supabase. אידמפוטנטי: הרצה חוזרת מעדכנת במקום לשכפל.

הרשאה: service role (כתיבה). האפליקציה עצמה קוראת רק בקריאה.

שימוש:
  python ingest_orders.py /tmp/orders.json --dry-run     # בדיקה בלי לכתוב
  python ingest_orders.py /tmp/orders.json               # קליטה אמיתית
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

SUPABASE_URL = os.environ.get("NEXT_PUBLIC_SUPABASE_URL", "").rstrip("/")
SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")


def request(method: str, path: str, payload=None, prefer: str = "return=representation"):
    url = f"{SUPABASE_URL}/rest/v1/{path}"
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "apikey": SERVICE_KEY,
            "Authorization": f"Bearer {SERVICE_KEY}",
            "Content-Type": "application/json",
            "Prefer": prefer,
        },
        method=method,
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        raw = resp.read().decode()
        return json.loads(raw) if raw.strip() else None


def upsert_document(doc: dict) -> str:
    """כותב/מעדכן הוראה ומחזיר את ה-id שלה."""
    payload = {
        "number": doc["number"],
        "topic": doc.get("topic", "")[:500],
        "issued_on": normalize_date(doc.get("issued_on")),
    }
    rows = request(
        "POST",
        "order_documents?on_conflict=number",
        payload,
        prefer="return=representation,resolution=merge-duplicates",
    )
    if not rows:
        raise RuntimeError(f"המסד לא החזיר רשומה עבור הוראה {doc['number']}")
    return rows[0]["id"]


def normalize_date(value: str | None) -> str | None:
    """dd.mm.yyyy ⇒ yyyy-mm-dd, אחרת None."""
    if not value:
        return None
    parts = value.strip().replace("/", ".").split(".")
    if len(parts) != 3:
        return None
    d, m, y = parts
    try:
        if len(y) != 4:
            return None
        return f"{int(y):04d}-{int(m):02d}-{int(d):02d}"
    except ValueError:
        return None


def replace_sections(document_id: str, sections: list[dict]) -> int:
    """מוחק את סעיפי ההוראה וכותב מחדש — כדי שלא יישארו סעיפים יתומים."""
    request("DELETE", f"order_sections?document_id=eq.{document_id}", prefer="return=minimal")
    if not sections:
        return 0

    payload = [
        {
            "document_id": document_id,
            "path": s["path"],
            "level": min(int(s.get("level", 1)), 4),
            "title": (s.get("title") or "")[:500],
            "body": (s.get("body") or "").strip(),
        }
        for s in sections
        if (s.get("body") or "").strip()
    ]
    if not payload:
        return 0

    # בקבוצות — כדי לא לחרוג מגודל הבקשה
    written = 0
    for i in range(0, len(payload), 100):
        batch = payload[i : i + 100]
        request("POST", "order_sections", batch, prefer="return=minimal")
        written += len(batch)
    return written


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("json_path")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    docs = json.loads(Path(args.json_path).read_text(encoding="utf-8"))

    if not args.dry_run and (not SUPABASE_URL or not SERVICE_KEY):
        print("חסרים NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY", file=sys.stderr)
        sys.exit(1)

    total_sections = 0
    for doc in docs:
        sections = doc.get("sections", [])
        valid = [s for s in sections if (s.get("body") or "").strip()]
        print(f"  {doc['number']} · {len(valid)} סעיפים · {doc.get('topic', '')[:45]}")

        if args.dry_run:
            total_sections += len(valid)
            continue

        doc_id = upsert_document(doc)
        written = replace_sections(doc_id, sections)
        total_sections += written

    print(f"\nהוראות: {len(docs)} | סעיפים: {total_sections}")
    if args.dry_run:
        print("(dry-run — לא נכתב דבר)")
    else:
        print("נקלט למאגר ✓")


if __name__ == "__main__":
    main()
