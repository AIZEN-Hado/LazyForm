"""Join collected questions with labels and split them BY COMPANY.

  fold0..fold4  development companies (boards.txt), used for training and 5-fold tuning
  test          60 other companies (from boards_test.txt), scored once at the end

All questions from one employer stay together, so the model is never scored on
an employer it was trained on.
"""
import csv
import hashlib
import json
import pathlib

from features import field_kind, question_hash

DATA = pathlib.Path(__file__).resolve().parent / "data"
TEST_COMPANIES = 60


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def read(name):
    return [json.loads(line) for line in (DATA / "raw" / name).open()]


def main():
    labels = {r["question_hash"]: r["label"] for r in csv.DictReader((DATA / "labels.csv").open())}
    dev, fresh = read("questions.jsonl"), read("questions_test.jsonl")
    # 60 of the fresh companies, picked by hash rather than by hand, because every question needs a label
    chosen = set(sorted({r["board"] for r in fresh}, key=lambda b: digest("final:" + b))[:TEST_COMPANIES])
    assert not chosen & {r["board"] for r in dev}, "a company is in both development and test"
    rows, unlabelled = [], 0
    for r in dev + [r for r in fresh if r["board"] in chosen]:
        h = question_hash(r["text"])
        if h not in labels:
            unlabelled += 1
            continue
        split = "test" if r["board"] in chosen else f"fold{int(digest('fold:' + r['board']), 16) % 5}"
        rows.append({**r, "id": len(rows), "hash": h, "label": labels[h], "split": split,
                     "kind": field_kind(r["type"], r["options"])})
    known = {r["hash"] for r in rows if r["split"] != "test"}
    for r in rows:
        r["seen"] = r["split"] == "test" and r["hash"] in known
    with (DATA / "raw" / "dataset.jsonl").open("w") as fh:
        for r in rows:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")
    for s in [f"fold{i}" for i in range(5)] + ["test"]:
        part = [r for r in rows if r["split"] == s]
        print(f"{s:5} {len({r['board'] for r in part}):3} companies {len(part):5} questions "
              f"{len({r['hash'] for r in part}):5} distinct {sum(r['label'] != 'other' for r in part):5} fillable")
    print(f"test questions with wording not in development data: {sum(r['split'] == 'test' and not r['seen'] for r in rows)}")
    print(f"skipped, not labelled: {unlabelled}")


if __name__ == "__main__":
    main()
