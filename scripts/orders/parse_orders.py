#!/usr/bin/env python3
"""
פרסור הוראות חללים: טקסט OCR ⇒ מבנה הוראות וסעיפים.

המסמך בנוי כך:
  מס' ההוראה: 04-01-01      ← מזהה ההוראה
  ... שם ההוראה: <נושא>
  N.                         ← סעיף ראשי
     א.                      ← סעיף משנה
        1)                   ← סעיף משנה-משנה
  (ואז N. הבא מתחיל מחזור חדש)

הפלט: JSON עם הוראות, וכל סעיף נושא נתיב מלא — 04-01-01 §2א1 —
כך שכל תשובה יכולה להצביע על מקום מדויק במסמך.

שימוש:
  python parse_orders.py /tmp/ord_best/all_text.txt /tmp/orders.json
"""
import json
import re
import sys
from pathlib import Path

# כותרות עמוד חוזרות — לא חלק מהתוכן
HEADER_PATTERNS = [
    re.compile(r"הוראות מקצועיות הרב הראשי"),
    re.compile(r"^\s*עמוד[: ].*מתוך"),
    re.compile(r"^\s*בלמ[\"']?ס\s*$"),
    re.compile(r"^\s*מס' ההוראה"),
]

# המספר עצמו ייחודי במסמך — מזהים אותו ישירות, בלי תלות בניסוח שלפניו
DOC_NO = re.compile(r"(\d{2}-\d{2}-\d{2})")
DATE = re.compile(r"(\d{1,2}\.\d{1,2}\.\d{4})")
TITLE = re.compile(r"(?:שם|שס|שם\s*ה)?הוראה\s*[:.]?\s*$")
TOPIC_LINE = re.compile(r"^[א-ת\"'\s]{10,}$")

L1 = re.compile(r"^\s*(\d{1,2})\.\s+(.+)$")            # 1. סעיף ראשי
L2 = re.compile(r"^\s*([א-ת])\.\s+(.+)$")               # א. סעיף משנה
L3 = re.compile(r"^\s*(\d{1,2})\)\s+(.+)$")             # 1) משנה-משנה


def is_header(line: str) -> bool:
    return any(p.search(line) for p in HEADER_PATTERNS)


def clean_lines(text: str) -> list[str]:
    out = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line or is_header(line):
            continue
        out.append(line)
    return out


def parse(text: str) -> list[dict]:
    lines = clean_lines(text)
    docs: list[dict] = []
    by_number: dict[str, list[dict]] = {}
    doc = None
    section = None
    # מחזור המספור: N. ⇒ א. ⇒ 1) ⇒ חוזר ל-א. הבא
    state = {"l1": None, "l2": None, "l3": None}
    expect_topic = False

    def flush():
        nonlocal section
        if section and doc and section["body"].strip():
            section["body"] = cleanup_body(section["body"])
            section["path"] = build_path(doc["number"], state_snapshot)
            doc["sections"].append(section)
        section = None

    state_snapshot = {}

    for line in lines:
        m_doc = DOC_NO.search(line)
        if m_doc:
            number = m_doc.group(1)
            if doc is None or doc["number"] != number:
                flush()
                if doc and doc["sections"]:
                    docs.append(doc)
                    by_number.setdefault(doc["number"], []).append(doc)
                # הוראה שמופיעה שוב (המסמך הוא לקט) — ממשיכים לאותה רשומה
                existing = by_number.get(number)
                if existing:
                    doc = existing[0]
                else:
                    doc = {"number": number, "topic": "", "issued_on": "", "sections": []}
                state.update(l1=None, l2=None, l3=None)
            continue

        m_date = DATE.search(line)
        if m_date and doc and not doc["issued_on"]:
            doc["issued_on"] = m_date.group(1)

        # "שם ההוראה:" לבדה — הנושא הוא השורה הבאה
        if doc and not doc["topic"] and TITLE.search(line):
            expect_topic = True
            continue
        if doc and not doc["topic"] and expect_topic:
            if len(line) > 8 and not line.startswith("["):
                doc["topic"] = line.strip()
                expect_topic = False
                continue

        m1 = L1.match(line)
        if m1 and doc:
            flush()
            state.update(l1=int(m1.group(1)), l2=None, l3=None)
            state_snapshot = dict(state)
            section = {"level": 1, "title": m1.group(2).strip(), "body": ""}
            continue

        m2 = L2.match(line)
        if m2 and doc:
            # א. רק כשיש סעיף ראשי פתוח — אחרת זו שורה רגילה
            if state["l1"] is not None and state["l3"] is None:
                flush()
                state.update(l2=m2.group(1), l3=None)
                state_snapshot = dict(state)
                section = {"level": 2, "title": m2.group(2).strip(), "body": ""}
                continue

        m3 = L3.match(line)
        if m3 and doc and state["l2"] is not None:
            flush()
            state.update(l3=int(m3.group(1)))
            state_snapshot = dict(state)
            section = {"level": 3, "title": m3.group(2).strip(), "body": ""}
            continue

        if section is not None:
            section["body"] += " " + line
        elif doc and not doc["topic"]:
            # שורה ראשונה לפני כל סעיף — הנושא של ההוראה
            if len(line) > 8 and not line.startswith("["):
                doc["topic"] = line

    flush()
    if doc and doc["sections"]:
        docs.append(doc)
        if doc not in by_number.get(doc["number"], []):
            by_number.setdefault(doc["number"], []).append(doc)

    # מיזוג: הוראה אחת לכל מספר, גם אם היא נפרסת על עמודים שאינם רצופים
    merged: dict[str, dict] = {}
    for d in docs:
        key = d["number"]
        if key not in merged:
            merged[key] = {"number": key, "topic": d["topic"], "issued_on": d["issued_on"], "sections": []}
        tgt = merged[key]
        if not tgt["topic"] and d["topic"]:
            tgt["topic"] = d["topic"]
        if not tgt["issued_on"] and d["issued_on"]:
            tgt["issued_on"] = d["issued_on"]
        seen = {(x["path"]) for x in tgt["sections"]}
        for sec in d["sections"]:
            if sec["path"] not in seen:
                tgt["sections"].append(sec)
                seen.add(sec["path"])

    return list(merged.values())


def build_path(doc_no: str, state: dict) -> str:
    parts = [doc_no, "§"]
    if state.get("l1") is not None:
        parts.append(str(state["l1"]))
    if state.get("l2"):
        parts.append(state["l2"])
    if state.get("l3") is not None:
        parts.append(str(state["l3"]))
    return "".join(parts)


def cleanup_body(text: str) -> str:
    text = re.sub(r"\s+", " ", text).strip()
    # הרעש של ה-OCR מהשוליים
    text = re.sub(r"^[^\w\u0590-\u05FF\"']+", "", text)
    return text


def main() -> None:
    src = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/ord_best/all_text.txt")
    dst = Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/orders.json")
    docs = parse(src.read_text(encoding="utf-8", errors="ignore"))

    total_sections = sum(len(d["sections"]) for d in docs)
    chars = sum(len(s["body"]) for d in docs for s in d["sections"])

    print(f"הוראות שזוהו: {len(docs)}")
    for d in docs:
        print(f"  {d['number']} · {d['topic'][:50] or '(ללא נושא)'} · {d['issued_on'] or '—'} · {len(d['sections'])} סעיפים")
    print(f"סה\"כ סעיפים: {total_sections} | תווים בסעיפים: {chars}")

    dst.write_text(json.dumps(docs, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"נשמר: {dst}")


if __name__ == "__main__":
    main()
