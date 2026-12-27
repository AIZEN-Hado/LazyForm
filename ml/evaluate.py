"""Every accuracy number in the README and model card comes from this script.

    python ml/evaluate.py            recompute them from ml/results.json (works from a clean checkout)
    python ml/evaluate.py --run DIR  refill the test forms in Chromium first; DIR holds the 1.1.0 extension

results.json holds no question text: only hashes, labels and what each engine did.
Exits with an error if the ship rule fails or the results belong to another model.
"""
import hashlib
import json
import pathlib
import subprocess
import sys
import tempfile

import numpy as np

from metrics import score

HERE = pathlib.Path(__file__).resolve().parent
RESULTS = HERE / "results.json"
MODEL_JS = HERE.parent / "extension" / "content" / "model.js"
SYSTEMS = {"old": "1.1.0: regex rules only", "new": "1.3.0: rules + model (shipped)", "model": "model only",
           "minilm": "MiniLM only (not shipped)", "minilm_rules": "rules + MiniLM (not shipped)"}


def run(old_ext):
    import parity
    from features import COMPANY
    rows = [json.loads(x) for x in (HERE / "data/raw/dataset.jsonl").open()]
    rows = [r for r in rows if r["split"] == "test"]
    tuned = json.loads((HERE / "tuned.json").read_text())
    ext = str(HERE.parent / "extension")
    mini = HERE / "data/raw/minilm_test.json"
    mini_cfg = HERE / "data/raw/minilm_tuned.json"
    jobs = {"old": [old_ext], "new": [ext], "model": [ext, "--no-rules", f"--grid=[[0,{tuned['alone']['add']}]]"]}
    if mini.exists() and mini_cfg.exists():
        t = json.loads(mini_cfg.read_text())
        jobs["minilm"] = [ext, f"--scores={mini}", "--no-rules", f"--grid=[[0,{t['alone']['add']}]]"]
        jobs["minilm_rules"] = [ext, f"--scores={mini}", f"--grid=[[{t['rules']['keep']},{t['rules']['add']}]]"]
    keys = {}
    with tempfile.TemporaryDirectory() as d:
        procs = {n: subprocess.Popen(["node", str(HERE / "browser_eval.mjs"), a[0], f"{d}/{n}.json", "test", *a[1:]], stdout=subprocess.DEVNULL)
                 for n, a in jobs.items()}
        for n, p in procs.items():
            assert p.wait() == 0, f"browser run failed: {n}"
            out = json.loads(pathlib.Path(f"{d}/{n}.json").read_text())
            keys[n] = next(iter(out.values())) if any(a.startswith("--grid") for a in jobs[n]) else out
    model = parity.load()
    companies = {b: i for i, b in enumerate(sorted({r["board"] for r in rows}, key=lambda b: hashlib.sha256(b.encode()).hexdigest()))}
    table = json.loads(mini.read_text()) if "minilm" in keys else None
    out = []
    for r in rows:
        text = r["text"].replace("[company]", COMPANY)
        row = {"q": r["hash"], "company": companies[r["board"]], "label": r["label"], "seen": r["seen"],
               "top": parity.predict(model, text, r["kind"]), **{n: k[str(r["id"])]["key"] for n, k in keys.items()}}
        if table:
            from minilm_key import lookup_key
            p = table["rows"][lookup_key(text)]
            row["minilm_top"] = [table["classes"][int(np.argmax(p))], max(p)]
        out.append(row)
    RESULTS.write_text(json.dumps({"model_sha256": sha(MODEL_JS), "rows": out}, separators=(",", ":")).replace('{"q"', '\n{"q"') + "\n")


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def macro_f1(rows, name):
    """Mean F1 over the profile keys that occur in the test set; blank counts as 'other'."""
    pairs = []
    for r in rows:
        ok, got = r["label"].split("|"), r[name] or "other"
        pairs.append((got if got in ok else ok[0], got))
    f1 = {}
    for k in sorted({g for g, _ in pairs} - {"other"}):
        tp = sum(g == k == p for g, p in pairs)
        f1[k] = 2 * tp / (sum(g == k for g, _ in pairs) + sum(p == k for _, p in pairs))
    return float(np.mean(list(f1.values()))), f1


def measure(rows, name):
    return score([{**r, "id": i} for i, r in enumerate(rows)], {i: {"key": r[name]} for i, r in enumerate(rows)})


def bootstrap(rows, name, base="old", n=2000):
    """95% intervals from resampling whole companies, because one employer's questions are alike."""
    ids = sorted({r["company"] for r in rows})
    stats = []
    for c in ids:
        part = [r for r in rows if r["company"] == c]
        a, b = measure(part, name), measure(part, base)
        stats.append([a["wrong"], a["filled"], a["right"], a["fillable"], b["wrong"], b["filled"], b["right"], b["fillable"]])
    s = np.array(stats, float)[np.random.default_rng(0).integers(0, len(ids), (n, len(ids)))].sum(axis=1)
    wrong, cover = s[:, 0] / s[:, 1], s[:, 2] / s[:, 3]
    ci = lambda x: [float(v) for v in np.percentile(x, [2.5, 97.5])]
    return {"wrong": ci(wrong), "coverage": ci(cover), "d_wrong": ci(wrong - s[:, 4] / s[:, 5]), "d_coverage": ci(cover - s[:, 6] / s[:, 7])}


def calibration(rows, field):
    seen = [(r[field][1], r[field][0] in r["label"].split("|")) for r in rows if r.get(field)]
    p, ok = np.array([a for a, _ in seen]), np.array([b for _, b in seen], float)
    bins = np.minimum((p * 10).astype(int), 9)
    table = [(b / 10, int((bins == b).sum()), p[bins == b].mean(), ok[bins == b].mean()) for b in range(10) if (bins == b).any()]
    return float(ok.mean()), sum(n * abs(a - b) for _, n, a, b in table) / len(p), table


def main():
    data = json.loads(RESULTS.read_text())
    rows = data["rows"]
    if data["model_sha256"] != sha(MODEL_JS):
        sys.exit("results.json was made with a different model.js: run python ml/evaluate.py --run DIR")
    pct = lambda x: f"{100 * x:.1f}%"
    span = lambda c: f"{100 * c[0]:.1f} to {100 * c[1]:.1f}"
    views = {f"All test questions ({len(rows)} from {len({r['company'] for r in rows})} companies)": rows,
             "Only wording never seen in development": [r for r in rows if not r["seen"]]}
    names = [n for n in SYSTEMS if n in rows[0]]
    for title, part in views.items():
        print(f"\n### {title}\n\n| Engine | Wrong fills | Wrong-fill rate (95% CI) | Coverage (95% CI) | Macro-F1 |\n| --- | --- | --- | --- | --- |")
        for n in names:
            m, c = measure(part, n), bootstrap(part, n)
            print(f"| {SYSTEMS[n]} | {m['wrong']} of {m['filled']} | {pct(m['wrong_rate'])} ({span(c['wrong'])}) | "
                  f"{pct(m['coverage'])} ({span(c['coverage'])}) | {macro_f1(part, n)[0]:.3f} |")
        c = bootstrap(part, "new")
        print(f"\nChange, new minus old, in points: wrong-fill rate {span(c['d_wrong'])}, coverage {span(c['d_coverage'])} (95% CI)")
    for field, name in (("top", "model"), ("minilm_top", "MiniLM")):
        if field in rows[0]:
            top1, ece, table = calibration(rows, field)
            print(f"\n{name}: top-1 accuracy {pct(top1)}, calibration error (ECE) {ece:.3f}")
            print("  " + "  ".join(f"[{lo:.1f}+] n={n} said {a:.2f} was {b:.2f}" for lo, n, a, b in table))
    from collections import Counter
    for n in ("old", "new"):
        errs = Counter((r[n], r["label"]) for r in rows if r[n] and r[n] not in r["label"].split("|"))
        print(f"\nMost common wrong fills, {n}: " + ", ".join(f"{a} for {b} ×{k}" for (a, b), k in errs.most_common(12)))
    f_old, f_new = macro_f1(rows, "old")[1], macro_f1(rows, "new")[1]
    print("\nPer key F1, old → new: " + ", ".join(f"{k} {f_old.get(k, 0):.2f}→{f_new[k]:.2f}" for k in f_new))
    old, new = measure(rows, "old"), measure(rows, "new")
    size = MODEL_JS.stat().st_size / 1024
    rule = {"lower wrong-fill rate": new["wrong_rate"] < old["wrong_rate"], "equal or better coverage": new["coverage"] >= old["coverage"],
            "model under 500 KB": size < 500}
    print("\nShip rule: " + ", ".join(f"{k} {'yes' if v else 'NO'}" for k, v in rule.items()) + f" ({size:.0f} KB)")
    if not all(rule.values()):
        sys.exit("ship rule not met")


if __name__ == "__main__":
    if "--run" in sys.argv:
        run(sys.argv[sys.argv.index("--run") + 1])
    main()
