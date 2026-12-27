"""Reference answers for ml/parity.mjs, computed in Python from the shipped model.js.

    python ml/parity.py           writes ml/parity.json
    python ml/parity.py --check   fails if parity.json is out of date
"""
import base64
import json
import pathlib
import sys

import numpy as np

import seeds
from features import features

HERE = pathlib.Path(__file__).resolve().parent
MODEL_JS = HERE.parent / "extension" / "content" / "model.js"
ODD = ["", "   ", "???", "LinkedInProfileURL", "e-mail*", "Años de experiencia", "国籍", "Name\u00a0(as on passport)",
       "GPA (4.0 scale)", "x" * 900, "Are you authorized to work in the US without sponsorship?", "İstanbul office?"]


def load(path=MODEL_JS):
    text = path.read_text()
    m = json.loads(text[text.index("{"):text.rindex("}") + 1])
    m["weights"] = np.frombuffer(base64.b64decode(m["weights"]), dtype=np.int8).reshape(-1, len(m["classes"])).astype(float)
    m["index"] = {f: i for i, f in enumerate(m["vocab"].split("\n"))}
    return m


def predict(m, text, kind=""):
    """(key, probability), or None when there is nothing to read. Same sums as matcher.js."""
    fs = features(text, kind)
    if not fs - {f"k {kind}"}:
        return None
    z = m["weights"][[m["index"][f] for f in sorted(fs) if f in m["index"]]].sum(axis=0) * m["scale"] / np.sqrt(len(fs))
    z = (z + np.array(m["bias"])) / m["temperature"]
    p = np.exp(z - z.max())
    p /= p.sum()
    return m["classes"][int(p.argmax())], round(float(p.max()), 6)


def main():
    m = load()
    cases = []
    for i, (text, _) in enumerate(seeds.rows()):
        cases.append((text, ["", "short", "yesno", "choice", "long"][i % 5]))
    cases += [(t, k) for t in ODD for k in ("", "yesno")]
    out = [{"text": t, "kind": k, "n": len(features(t, k)), "answer": predict(m, t, k)} for t, k in cases]
    text = json.dumps(out, ensure_ascii=False, indent=0) + "\n"
    target = HERE / "parity.json"
    if "--check" in sys.argv:
        old = json.loads(target.read_text())
        same = len(old) == len(out) and all(
            a["text"] == b["text"] and a["n"] == b["n"] and (a["answer"] is None) == (b["answer"] is None) and
            (a["answer"] is None or (a["answer"][0] == b["answer"][0] and abs(a["answer"][1] - b["answer"][1]) < 1e-5))
            for a, b in zip(old, out))
        sys.exit(0 if same else "parity.json is out of date: run python ml/parity.py")
    target.write_text(text)
    print(f"{len(out)} reference answers")


if __name__ == "__main__":
    main()
