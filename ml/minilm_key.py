import re


def lookup_key(text):
    """Joins a question seen in the browser to its MiniLM scores (see lookup() in browser_eval.mjs)."""
    return re.sub(r"[^A-Za-z0-9]+", "", text).lower()[:300]
