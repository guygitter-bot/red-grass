#!/usr/bin/env python3
"""איסוף דיווחי הקונגרס (PTR) ל"בורסאי". ספרייה סטנדרטית בלבד; מריצים משורש המאגר.

    python3 bursa/congress/sync.py --dry-run     # רק ספירות, בלי לשלוח לשרת
    python3 bursa/congress/sync.py               # צריך ANTHROPIC_API_KEY (המפתח מתקבל ממנו בנגזרת, ראו worker.js `ingestKey`)

הזרימה: (1) מי ה-DocID שכבר ידועים בשרת (/congress/known) (2) האינדקס של בית הנבחרים לימים האחרונים
(3) לכל דיווח חדש (עד --max-docs) הורדה וקריאה של ה-PDF עם pdftotext (poppler) (4) שליחה בקבוצות קטנות ל-/congress/ingest.
קריאת ה-PDF והאינדקס: `.claude/skills/trader-pelosi/ptr.py` (day-trader-skill, MIT).

היומן של GitHub Actions ציבורי: מודפסות רק ספירות – אף פעם לא שמות, מניות או שורות.
דיווח ציבורי לפי חוק STOCK – מגיע ימים עד שבועות אחרי העסקה. לא מידע פנימי ולא ייעוץ השקעות.
"""

import argparse
import datetime as dt
import hashlib
import hmac
import importlib.util
import json
import os
import sys
import urllib.error
import urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PTR_PATH = os.path.join(ROOT, ".claude", "skills", "trader-pelosi", "ptr.py")
DEFAULT_API = "https://bursa-api.guygitter.workers.dev"
KEY_TEXT = b"bursa congress ingest v1"  # זהה ל-ingestKey ב-bursa/api/worker.js
MAX_BODY = 40 * 1024  # הגבלת הגוף בשרת היא 64KB – נשארים הרבה מתחת
UA = "bursa-congress-sync/1.0 (+https://bursa-app.pages.dev)"
KINDS = ("purchase", "sale", "partial sale", "exchange")


def load_ptr():
    spec = importlib.util.spec_from_file_location("ptr", PTR_PATH)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def ingest_key(secret):
    return hmac.new(secret.encode("utf-8"), KEY_TEXT, hashlib.sha256).hexdigest()


def post(api, path, body, key):
    req = urllib.request.Request(
        api.rstrip("/") + path, data=json.dumps(body).encode("utf-8"), method="POST",
        headers={"content-type": "application/json", "x-ingest-key": key, "user-agent": UA})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def compact(filing, report):
    """הדיווח בצורה קטנה לשליחה: רק מה שהשרת צריך (והוא בודק הכול מחדש)."""
    rows = []
    for r in report.get("rows", [])[:80]:
        rows.append({"owner": r.get("owner") or "", "ticker": r.get("ticker") or "",
                     "asset": r.get("asset") or "", "type": r.get("type_name") or "",
                     "date": r.get("date") or "", "amount": r.get("amount") or ""})
    member = " ".join(x for x in (filing.get("first"), filing.get("last")) if x).strip()
    return {"doc": filing["doc_id"], "year": filing["year"], "member": member,
            "district": filing.get("district") or "", "filed": filing["filed"],
            "rows": [r for r in rows if r["ticker"]]}


def batches(reports, max_reports=5):
    """קבוצות של עד 5 דיווחים וגם לא גדולות מדי."""
    cur = []
    for rep in reports:
        trial = cur + [rep]
        if cur and (len(trial) > max_reports or len(json.dumps({"reports": trial})) > MAX_BODY):
            yield cur
            cur = [rep]
        else:
            cur = trial
    if cur:
        yield cur


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--dry-run", action="store_true", help="בלי שליחה לשרת; מדפיס ספירות בלבד")
    ap.add_argument("--api", default=os.environ.get("BURSA_API") or DEFAULT_API)
    ap.add_argument("--days", type=int, default=45, help="כמה ימים אחורה באינדקס")
    ap.add_argument("--limit", type=int, default=400, help="כמה דיווחים לכל היותר מהאינדקס")
    ap.add_argument("--max-docs", type=int, default=40, help="כמה דיווחים חדשים לקרוא בהרצה אחת")
    ap.add_argument("--pdf-dir", default="/tmp/ptr")
    args = ap.parse_args(argv)

    ptr = load_ptr()
    key = ""
    known = set()
    if not args.dry_run:
        secret = os.environ.get("ANTHROPIC_API_KEY", "")
        if not secret:
            print("חסר ANTHROPIC_API_KEY")
            return 2
        key = ingest_key(secret)
        try:
            known = set(post(args.api, "/congress/known", {}, key).get("docs", []))
        except (urllib.error.URLError, OSError, ValueError) as exc:
            print("השרת לא ענה על /congress/known (%s)" % getattr(exc, "code", type(exc).__name__))
            return 1
    print("דיווחים ידועים בשרת: %d" % len(known))

    today = dt.date.today()
    since = (today - dt.timedelta(days=args.days)).isoformat()
    rows = []
    for year in sorted({today.year, dt.date.fromisoformat(since).year}):
        try:
            rows += ptr.load_index(year)
        except ptr.PtrError:
            print("האינדקס של %d לא נטען" % year)
    picked = ptr.select(rows, None, "P", since)[:args.limit]
    fresh = [r for r in picked if r["doc_id"] not in known and r.get("filed")]
    print("בקשות PTR בטווח: %d, חדשות: %d" % (len(picked), len(fresh)))

    reports, failed, empty, trades = [], 0, 0, 0
    for filing in fresh[:args.max_docs]:
        try:
            _, rep = ptr._fetch_and_read(filing["doc_id"], filing["year"], args.pdf_dir, filing["filed"])
        except (ptr.PtrError, OSError):
            failed += 1
            continue
        if rep is None:
            print("pdftotext לא מותקן")
            return 2
        out = compact(filing, rep)
        # דיווח בלי שורות (למשל PDF סרוק) נרשם כידוע, כדי לא לנסות אותו שוב כל פעם
        empty += 0 if out["rows"] else 1
        trades += len(out["rows"])
        reports.append(out)
    print("נקראו: %d, שורות עם מניה: %d, בלי שורות: %d, נכשלו: %d, נשארו לריצה הבאה: %d" % (
        len(reports), trades, empty, failed, max(0, len(fresh) - args.max_docs)))

    if args.dry_run:
        print("dry-run: לא נשלח כלום")
        return 0
    sent_rows = sent_alerts = 0
    for group in batches(reports):
        try:
            res = post(args.api, "/congress/ingest", {"reports": group}, key)
        except (urllib.error.URLError, OSError, ValueError) as exc:
            print("שליחה נכשלה (%s)" % getattr(exc, "code", type(exc).__name__))
            return 1
        sent_rows += res.get("rows", 0)
        sent_alerts += res.get("alerts", 0)
    print("נשלחו: %d דיווחים, שורות חדשות בשרת: %d, התראות: %d" % (len(reports), sent_rows, sent_alerts))
    return 0


if __name__ == "__main__":
    sys.exit(main())
