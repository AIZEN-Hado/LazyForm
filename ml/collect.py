"""Collect application questions from public Greenhouse job boards.

Only what an applicant sees on a public form is kept: the question, the field
type and the answer options. Job text, people and links are never stored, and
the employer's name is replaced with "[company]".

    python ml/collect.py boards.txt questions.jsonl             training companies
    python ml/collect.py boards_test.txt questions_test.jsonl   final test companies
Output goes to ml/data/raw/, which git ignores.
"""
import concurrent.futures as cf
import html
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent
API = "https://boards-api.greenhouse.io/v1/boards/"
JOBS_PER_BOARD = 6
WORKERS = 6


def get(url, tries=3):
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (403, 404):
                return None
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
            pass
        time.sleep(1.5 * (attempt + 1))
    return None


def clean(text, names):
    text = html.unescape(re.sub(r"<[^>]+>", " ", html.unescape(text or "")))
    text = re.sub(r"https?://\S+|\S+@\S+\.\w+", " ", text)
    for name in names:
        text = re.sub(rf"(?<!\w){re.escape(name)}(?!\w)", "[company]", text, flags=re.I)
    return re.sub(r"\s+", " ", text).strip()


def spread(jobs, n):
    """Pick jobs from different departments / titles, not n copies of one role."""
    jobs = sorted(jobs, key=lambda j: (j.get("title") or "", j["id"]))
    if len(jobs) <= n:
        return jobs
    return [jobs[i * len(jobs) // n] for i in range(n)]


def board(token):
    listing = get(f"{API}{token}/jobs")
    if not listing or not listing.get("jobs"):
        return token, []
    seen = {}
    for job in spread(listing["jobs"], JOBS_PER_BOARD):
        d = get(f"{API}{token}/jobs/{job['id']}?questions=true")
        if not d or (d.get("language") or "en") != "en":
            continue
        names = {token, d.get("company_name") or token}
        names |= {re.sub(r"[, ]+(inc|llc|ltd|gmbh|corp|corporation|labs|technologies)\.?$", "", n, flags=re.I) for n in names}
        names = sorted((n for n in names if len(n) > 2), key=len, reverse=True)
        groups = [("form", q) for q in d.get("questions") or []]
        groups += [("form", q) for q in d.get("location_questions") or []]
        for c in d.get("compliance") or []:
            groups += [("eeo", q) for q in c.get("questions") or []]
        groups += [("eeo", q) for q in (d.get("demographic_questions") or {}).get("questions") or []]
        for source, q in groups:
            text = clean(q.get("label"), names)
            fields = q.get("fields") or [{"type": q.get("type"), "values": q.get("answer_options") or []}]
            # Attachments have their own rule in the extension; hidden fields are never shown
            fields = [f for f in fields if f.get("type") not in ("input_file", "input_hidden")]
            if not text or not fields or any(f.get("name") in ("resume_text",) for f in fields):
                continue
            f = fields[0]
            opts = [clean(str(v.get("label")), names) for v in f.get("values") or []][:400]
            key = text.lower()
            seen.setdefault(key, {
                "board": token, "source": source, "text": text,
                "type": f.get("type") or "", "options": opts, "required": bool(q.get("required")),
            })
        time.sleep(0.15)
    return token, list(seen.values())


def main(boards="boards.txt", out="questions.jsonl"):
    path_out = ROOT / "data" / "raw" / out
    tokens = sorted(set((ROOT / boards).read_text().split()))
    path_out.parent.mkdir(parents=True, exist_ok=True)
    rows, live = [], 0
    with cf.ThreadPoolExecutor(WORKERS) as pool:
        for token, got in pool.map(board, tokens):
            live += bool(got)
            rows += got
    with path_out.open("w") as fh:
        for r in rows:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(f"{live}/{len(tokens)} boards live, {len(rows)} questions, {len({r['text'].lower() for r in rows})} unique")


if __name__ == "__main__":
    main(*sys.argv[1:])
