"""Text → features. extension/content/matcher.js mirrors this file exactly;
ml/parity.mjs fails the build if the two ever disagree."""
import hashlib
import re

# Stand-in for the employer's name when a question is evaluated or rendered
COMPANY = "Acme"


def question_hash(text):
    """Identity of a question. The text itself is not published, so this is what the repo stores."""
    key = re.sub(r"\W+", " ", text.lower()).strip()
    return hashlib.sha256(key.encode()).hexdigest()[:16]


def normalise(text):
    text = re.sub(r"([a-z])([A-Z])", r"\1 \2", text)
    text = re.sub(r"[^A-Za-z0-9]+", " ", text)
    return text.lower().strip()[:400]


def field_kind(ftype, options):
    """What the browser can see about the control: long text, yes/no, a choice, or short text."""
    if ftype == "textarea":
        return "long"
    if ftype.startswith("multi_value"):
        opts = {normalise(o) for o in options}
        return "yesno" if {"yes", "no"} <= opts and len(opts) <= 3 else "choice"
    return "short"


def features(text, kind=""):
    """Set of features: words, word pairs, 3-5 letter chunks, and the kind of field."""
    words = normalise(text).split()
    out = {f"w {w}" for w in words}
    out |= {f"b {a} {b}" for a, b in zip(words, words[1:])}
    for w in words:
        padded = f" {w} "
        for n in (3, 4, 5):
            for i in range(len(padded) - n + 1):
                out.add("c" + padded[i:i + n])
    if words:
        out.add(f"n {'1' if len(words) <= 3 else '2' if len(words) <= 8 else '3'}")
    if kind:
        out.add(f"k {kind}")
    return out
