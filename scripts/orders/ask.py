#!/usr/bin/env python3
"""
מנוע רב הפקודות — תשובה מועתקת מהמקור, לא מנוסחת על ידו.

העיקרון שממנו נגזר הכל:
  המודל לא כותב עובדות. הוא מצביע על סעיף ומעתיק ממנו משפט.
  הקוד בודק שהמשפט קיים בסעיף, אות באות. אם לא — אין תשובה.

למה זה קריטי: אם סעיף אומר "24 שעות" והמודל ינסח "48 שעות" עם ציטוט
נכון, בדיקת הציטוט לבדה לא תתפוס את זה. לכן הציטוט עצמו הוא התשובה,
וכל מספר בתקציר חייב להופיע בציטוט.

שלבים:
  1. אחזור      — search_orders מחזיר 15 סעיפים מדורגים
  2. שער סירוב  — ציון מתחת לסף ⇒ "אין תשובה במאגר", בלי מודל בכלל
  3. בחירה      — המודל בוחר סעיף אחד ומעתיק ממנו משפט
  4. אימות      — המשפט חייב להיות תת-מחרוזת של הסעיף; המספרים בתקציר
                  חייבים להופיע בציטוט
  5. פלט        — הציטוט verbatim + המקור + תקציר מאומת (או בלי תקציר)

שימוש:
  python ask.py "תוך כמה זמן מדווחים על אירוע חריג?"
  python ask.py --json "..."
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import unicodedata
import urllib.request
from dataclasses import dataclass, asdict

SUPABASE_URL = os.environ.get("NEXT_PUBLIC_SUPABASE_URL", "").rstrip("/")
ANON_KEY = os.environ.get("NEXT_PUBLIC_SUPABASE_ANON_KEY", "")
ACCESS_TOKEN = os.environ.get("SUPABASE_ACCESS_TOKEN", "")  # משתמש מחובר (RLS)
LLM_URL = os.environ.get("LOCAL_LLM_URL", "http://127.0.0.1:8000/v1/chat/completions")
LLM_MODEL = os.environ.get("LOCAL_LLM_MODEL", "nemotron-bolt")

MIN_SCORE = float(os.environ.get("ORDERS_MIN_SCORE", "0.02"))  # סף סירוב
TOP_K = 15
PICK_K = 5

NO_ANSWER = "אין תשובה במאגר הפקודות."


@dataclass
class Clause:
    path: str
    document_number: str
    title: str
    body: str
    score: float


@dataclass
class Answer:
    answered: bool
    quote: str = ""
    source_path: str = ""
    source_title: str = ""
    summary: str = ""
    reason: str = ""
    candidates: int = 0
    top_score: float = 0.0


# ---------- נירמול והשוואה ----------

def normalize(text: str) -> str:
    """נירמול לצורך השוואה: גרשיים, מקפים, רווחים, ניקוד."""
    text = unicodedata.normalize("NFKC", text)
    text = re.sub(r"[\u0591-\u05C7]", "", text)          # ניקוד
    text = text.replace("\u2018", "'").replace("\u2019", "'").replace("״", '"').replace("׳", "'")
    text = re.sub(r"[أإ\"]", "", text) if False else text
    text = text.replace('"', "").replace("'", "")
    text = re.sub(r"[־–—]", "-", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def is_substring(quote: str, body: str) -> bool:
    """האם הציטוט מופיע בסעיף — אחרי נירמול, וסובל שינוי רווחים בלבד."""
    q, b = normalize(quote), normalize(body)
    if not q:
        return False
    if q in b:
        return True
    # גמישות מינימלית: רווחים בין מילים
    pattern = r"\s+".join(re.escape(w) for w in q.split())
    return re.search(pattern, b) is not None


def numbers_in(text: str) -> set[str]:
    return set(re.findall(r"\d+", normalize(text)))


# ---------- אחזור ----------

def search(question: str, limit: int = TOP_K) -> list[Clause]:
    if not SUPABASE_URL or not ANON_KEY:
        raise RuntimeError("חסרים NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY")
    token = ACCESS_TOKEN or ANON_KEY
    payload = json.dumps({"q": question, "lim": limit}).encode()
    req = urllib.request.Request(
        f"{SUPABASE_URL}/rest/v1/rpc/search_orders",
        data=payload,
        headers={
            "apikey": ANON_KEY,
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        rows = json.loads(resp.read().decode() or "[]")
    return [
        Clause(
            path=r["path"],
            document_number=r["document_number"],
            title=r.get("title") or "",
            body=r["body"],
            score=float(r.get("score") or 0),
        )
        for r in rows
    ]


# ---------- בחירת הציטוט ----------

PICK_PROMPT = """אתה מנוע חילוץ בפקודות צבאיות. תפקידך היחיד: לבחור סעיף אחד מהרשימה ולהעתיק ממנו משפט אחד במלואו.

חוקים שאסור להפר:
1. אסור לכתוב בעצמך. מותר רק להעתיק רצף מילים קיים מהסעיף, אות באות.
2. אסור לשנות מספר, תאריך, שעה או שם.
3. אם אין ברשימה סעיף שעונה על השאלה — החזר clause_id ריק.

החזר JSON בלבד:
{"clause_id": "<path>", "quote": "<המשפט המועתק>", "summary": "<עד 12 מילים בעברית פשוטה, או ריק>"}
"""


def pick(question: str, clauses: list[Clause]) -> dict:
    listing = "\n".join(
        f"- id: {c.path} | {c.title}\n  {c.body}" for c in clauses[:PICK_K]
    )
    body = {
        "model": LLM_MODEL,
        "messages": [
            {"role": "system", "content": PICK_PROMPT},
            {"role": "user", "content": f"סעיפים:\n{listing}\n\nשאלה: {question}"},
        ],
        "temperature": 0,
        "max_tokens": 900,
    }
    req = urllib.request.Request(
        LLM_URL,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=180) as resp:
        data = json.loads(resp.read().decode())
    content = data["choices"][0]["message"].get("content") or ""
    return json.loads(extract_json(content))


def extract_json(text: str) -> str:
    start = text.find("{")
    end = text.rfind("}")
    return text[start : end + 1] if start >= 0 and end > start else "{}"


# ---------- הזרימה ----------

def ask(question: str) -> Answer:
    clauses = search(question)
    if not clauses:
        return Answer(answered=False, reason="לא נמצאו סעיפים קשורים", candidates=0)

    top = clauses[0].score
    if top < MIN_SCORE:
        return Answer(
            answered=False,
            reason="ההתאמה למאגר חלשה מדי",
            candidates=len(clauses),
            top_score=top,
        )

    try:
        picked = pick(question, clauses)
    except Exception as exc:  # המודל למטה / החזיר זבל
        return Answer(
            answered=False,
            reason=f"מנוע הניסוח לא זמין ({type(exc).__name__})",
            candidates=len(clauses),
            top_score=top,
        )

    path = (picked.get("clause_id") or "").strip()
    quote = (picked.get("quote") or "").strip()
    summary = (picked.get("summary") or "").strip()

    if not path or not quote:
        return Answer(answered=False, reason="לא נמצא סעיף מתאים", candidates=len(clauses), top_score=top)

    clause = next((c for c in clauses if c.path == path), None)
    if clause is None:
        return Answer(answered=False, reason="המודל הצביע על סעיף שלא נשלח", candidates=len(clauses), top_score=top)

    if not is_substring(quote, clause.body):
        return Answer(
            answered=False,
            reason="הציטוט אינו מופיע בסעיף — התשובה נפסלה",
            candidates=len(clauses),
            top_score=top,
        )

    # כל מספר בתקציר חייב להופיע בציטוט
    if summary and not numbers_in(summary) <= numbers_in(quote + " " + clause.body):
        summary = ""
    if summary and not numbers_in(summary) <= numbers_in(quote):
        summary = ""

    return Answer(
        answered=True,
        quote=quote,
        source_path=clause.path,
        source_title=clause.title,
        summary=summary,
        candidates=len(clauses),
        top_score=top,
    )


def render(a: Answer) -> str:
    if not a.answered:
        return f"{NO_ANSWER}\n({a.reason})"
    parts = [a.quote]
    parts.append(f"\nמקור: {a.source_path}" + (f" — {a.source_title}" if a.source_title else ""))
    if a.summary:
        parts.append(f"בקצרה: {a.summary}")
    return "\n".join(parts)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("question")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()

    answer = ask(args.question)
    if args.json:
        print(json.dumps(asdict(answer), ensure_ascii=False, indent=2))
    else:
        print(render(answer))


if __name__ == "__main__":
    main()
