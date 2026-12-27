"""Wrong-fill rate and coverage, shared by tuning and evaluation."""


def score(rows, outcomes):
    """rows need id and label ('a|b' = either is right); outcomes map id → {'key': filled key or None}."""
    filled = wrong = fillable = right = 0
    for r in rows:
        key, ok = outcomes[r["id"]]["key"], r["label"].split("|")
        if key:
            filled += 1
            wrong += key not in ok
        if ok != ["other"]:
            fillable += 1
            right += bool(key) and key in ok
    return {"questions": len(rows), "filled": filled, "wrong": wrong, "fillable": fillable, "right": right,
            "wrong_rate": wrong / max(filled, 1), "coverage": right / max(fillable, 1)}
