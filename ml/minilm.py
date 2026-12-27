"""Reference only, not shipped: how much accuracy does the 300 KB model give up
against a fine-tuned transformer (all-MiniLM-L6-v2, 90 MB)?

Trained on fold1-fold4, calibrated on fold0. Writes probabilities that
ml/browser_eval.mjs --scores= can use in place of the shipped model.

    pip install torch transformers
    python ml/minilm.py <folder with the all-MiniLM-L6-v2 files>
"""
import json
import sys

import numpy as np
import torch
from scipy.optimize import minimize_scalar
from transformers import AutoModelForSequenceClassification, AutoTokenizer

from features import COMPANY
from minilm_key import lookup_key
from train import HERE, dataset, examples, gold, softmax

EPOCHS, BATCH, LR, HEAD_LR = 12, 32, 1e-4, 2e-3


def main(folder):
    torch.manual_seed(0)
    rows = dataset()
    best = {}
    for t, _, y, w in examples([r for r in rows if r["split"] in ("fold1", "fold2", "fold3", "fold4")]):
        best[(t.strip(), y)] = max(w, best.get((t.strip(), y), 0))
    data = [(t, y, w) for (t, y), w in best.items()]
    classes = sorted({y for _, y, _ in data})
    tok = AutoTokenizer.from_pretrained(folder)
    net = AutoModelForSequenceClassification.from_pretrained(folder, num_labels=len(classes))
    steps = EPOCHS * (len(data) // BATCH + 1)
    # The new classification layer starts from random numbers, so it learns faster than the pretrained part
    head = list(net.classifier.parameters())
    opt = torch.optim.AdamW([{"params": [p for n, p in net.named_parameters() if not n.startswith("classifier")], "lr": LR},
                             {"params": head, "lr": HEAD_LR}], weight_decay=0.01)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, [LR, HEAD_LR], total_steps=steps, pct_start=0.1)
    rng = np.random.default_rng(0)
    encode = lambda texts: tok(texts, padding=True, truncation=True, max_length=64, return_tensors="pt")
    net.train()
    for epoch in range(EPOCHS):
        # Questions of similar length share a batch, which avoids most of the padding
        order, total = sorted(range(len(data)), key=lambda j: len(data[j][0]) * rng.uniform(0.8, 1.25)), 0.0
        for i in rng.permutation(np.arange(0, len(data), BATCH)):
            part = [data[j] for j in order[i:i + BATCH]]
            y = torch.tensor([classes.index(p[1]) for p in part])
            w = torch.tensor([p[2] for p in part], dtype=torch.float32)
            loss = (torch.nn.functional.cross_entropy(net(**encode([p[0] for p in part])).logits, y, reduction="none") * w).sum() / w.sum()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(), 1.0)
            opt.step(); sched.step(); opt.zero_grad()
            total += float(loss)
        print(f"epoch {epoch + 1} loss {total / (len(data) // BATCH + 1):.3f}", flush=True)

    net.eval()

    def logits(part):
        texts = [r["text"].replace("[company]", COMPANY) for r in part]
        with torch.no_grad():
            return np.concatenate([net(**encode(texts[i:i + 128])).logits.numpy() for i in range(0, len(texts), 128)]).astype(float)

    cal = [r for r in rows if r["split"] == "fold0"]
    z, y = logits(cal), np.array([classes.index(gold(r)[0]) if gold(r)[0] in classes else 0 for r in cal])
    temp = float(minimize_scalar(lambda t: -np.log(softmax(z / t)[np.arange(len(y)), y] + 1e-12).mean(), bounds=(0.05, 10), method="bounded").x)
    print(f"fold0 top-1 {np.mean([classes[i] in gold(r) for i, r in zip(z.argmax(1), cal)]):.3f}, temperature {temp:.3f}")
    for split in ("fold0", "test"):
        part = [r for r in rows if r["split"] == split]
        p = softmax(logits(part) / temp)
        table = {lookup_key(r["text"].replace("[company]", COMPANY)): [round(float(x), 5) for x in q] for r, q in zip(part, p)}
        (HERE / f"data/raw/minilm_{split}.json").write_text(json.dumps({"classes": classes, "thresholds": {"keep": 0, "add": 1}, "rows": table}))


if __name__ == "__main__":
    main(sys.argv[1])
