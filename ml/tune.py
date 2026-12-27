"""Choose temperature and thresholds by 5-fold cross-validation on development companies.

Each fold's model is trained on the other four, then the real extension fills the
held-out companies' questions in Chromium.

Rule, fixed before the final test set was scored: among settings whose coverage is
at least the old engine's plus 0.5 points, take the lowest wrong-fill rate.

    python ml/tune.py      writes ml/tuned.json
"""
import json
import pathlib
import subprocess
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

import numpy as np
from scipy.optimize import minimize_scalar

from metrics import score
from train import HERE, TUNED, Matcher, dataset, gold, softmax

KEEP = [0.0, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2]
ADD = [0.6, 0.8]
ALONE = [0.3, 0.5, 0.6, 0.7, 0.8, 0.9]  # least confidence when the model works without the rules
GRID = [(k, a) for k in KEEP for a in ADD]
MARGIN = 0.005
FOLDS = [f"fold{i}" for i in range(5)]


def fit_fold(fold):
    rows = dataset()
    m = Matcher().fit([r for r in rows if r["split"] not in (fold, "test")])
    held = [r for r in rows if r["split"] == fold]
    return m, m.logits(held), [[m.classes.index(g) for g in gold(r)[:1]][0] for r in held], held


def browser(ext, out, split, *flags):
    subprocess.run(["node", str(HERE / "browser_eval.mjs"), str(ext), str(out), split, *flags], check=True, stdout=subprocess.DEVNULL)
    return {int(k): v for k, v in json.loads(pathlib.Path(out).read_text()).items()}


def main(old_ext):
    dev = [r for r in dataset() if r["split"] != "test"]
    with ProcessPoolExecutor(4) as pool:
        folds = list(pool.map(fit_fold, FOLDS))

    def nll(t):
        return np.concatenate([-np.log(softmax(z / t)[np.arange(len(y)), y] + 1e-12) for _, z, y, _ in folds]).mean()
    temperature = round(float(minimize_scalar(nll, bounds=(0.05, 5), method="bounded").x), 4)
    top1 = np.mean([m.classes[i] in gold(r) for m, z, _, held in folds for i, r in zip(z.argmax(1), held)])
    print(f"cross-validation: top-1 {top1:.3f}, NLL {nll(temperature):.3f}, temperature {temperature}")

    tmp = pathlib.Path(tempfile.mkdtemp())
    for f, (m, *_) in zip(FOLDS, folds):
        m.export(tmp / f"{f}.js", temperature, {"keep": 0, "add": 1})
    with ThreadPoolExecutor(3) as pool:
        old = pool.submit(browser, old_ext, tmp / "old.json", ",".join(FOLDS))
        runs = list(pool.map(lambda f: browser_grid(f, GRID, f"--model={tmp / f}.js"), FOLDS))
        solo = list(pool.map(lambda f: browser_grid(f, [(0, a) for a in ALONE], f"--model={tmp / f}.js", "--no-rules"), FOLDS))
        base = score(dev, old.result())
    print(f"old engine            wrong {base['wrong_rate']:.4f}  coverage {base['coverage']:.4f}")
    results = []
    for k, a in GRID:
        out = {i: v for run in runs for i, v in run[f"{k:g},{a:g}"].items()}
        s = score(dev, out)
        results.append({"keep": k, "add": a, "wrong_rate": round(s["wrong_rate"], 4), "coverage": round(s["coverage"], 4)})
        print(f"keep {k:<5} add {a:<4}  wrong {s['wrong_rate']:.4f}  coverage {s['coverage']:.4f}")
    best = choose(results, base)
    alone = []
    for a in ALONE:
        s = score(dev, {i: v for run in solo for i, v in run[f"0,{a:g}"].items()})
        alone.append({"add": a, "wrong_rate": round(s["wrong_rate"], 4), "coverage": round(s["coverage"], 4)})
        print(f"model alone add {a:<4} wrong {s['wrong_rate']:.4f}  coverage {s['coverage']:.4f}")
    print("chosen", best)
    TUNED.write_text(json.dumps({
        "temperature": temperature, "thresholds": {"keep": best["keep"], "add": best["add"]},
        "alone": choose(alone, base),
        "cv": {"top1": round(float(top1), 4), "old": {k: round(base[k], 4) for k in ("wrong_rate", "coverage")}, "new": best},
    }, indent=2) + "\n")


def browser_grid(split, grid, *flags):
    """Outcomes of the current extension on one split, for each (keep, add) pair."""
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(["node", str(HERE / "browser_eval.mjs"), str(HERE.parent / "extension"), f"{d}/o.json", split,
                        f"--grid={json.dumps(grid)}", *flags], check=True, stdout=subprocess.DEVNULL)
        res = json.loads(pathlib.Path(f"{d}/o.json").read_text())
    return {g: {int(k): v for k, v in o.items()} for g, o in res.items()}


def tune_minilm(old_ext):
    """The same rule for the MiniLM reference, on fold0, which it was not trained on."""
    rows = [r for r in dataset() if r["split"] == "fold0"]
    scores = f"--scores={HERE / 'data/raw/minilm_fold0.json'}"
    with ThreadPoolExecutor(3) as pool:
        old = pool.submit(browser, old_ext, tempfile.mkdtemp() + "/old.json", "fold0")
        rules = pool.submit(browser_grid, "fold0", GRID, scores)
        alone = pool.submit(browser_grid, "fold0", [(0, a) for a in ALONE], scores, "--no-rules")
    base = score(rows, old.result())
    table = lambda runs: [{"keep": float(g.split(",")[0]), "add": float(g.split(",")[1]), **score(rows, o)} for g, o in runs.items()]
    best = {"rules": choose(table(rules.result()), base), "alone": choose(table(alone.result()), base)}
    (HERE / "data/raw/minilm_tuned.json").write_text(json.dumps(best, indent=2))
    print("old engine on fold0", base, "\nchosen", best)


def choose(results, base):
    """Lowest wrong-fill rate among settings that beat the old coverage; else the best coverage there is."""
    ok = [r for r in results if r["coverage"] >= base["coverage"] + MARGIN]
    return min(ok, key=lambda r: (r["wrong_rate"], -r["coverage"])) if ok else max(results, key=lambda r: r["coverage"])


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[2] == "--minilm":
        tune_minilm(sys.argv[1])
    elif len(sys.argv) == 2:
        main(sys.argv[1])
    else:
        sys.exit("usage: python ml/tune.py <folder of the 1.1.0 extension> [--minilm]")
