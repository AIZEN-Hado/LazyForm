# Model card: LazyForm question matcher

A small text classifier that reads an application question and names the profile entry it asks for, or `other` when the question should be left to the user. It runs inside the extension, in plain JavaScript, with no network access.

| | |
| --- | --- |
| Type | Logistic regression on words, word pairs and 3–5 letter chunks, plus the kind of field |
| Size | 296 KB: 4,000 features × 51 classes, 8-bit weights |
| Confidence | One calibration temperature, fitted by cross-validation |
| Trained on | 4,160 questions from 155 companies (see [data/DATASET_CARD.md](data/DATASET_CARD.md)) and 546 examples written by an AI assistant ([seeds.py](seeds.py)) |
| Never trained on | Anything a LazyForm user typed, saved or opened |

## How the extension uses it

1. A browser hint (`autocomplete`, `type=email`, `type=tel`) wins outright.
2. A keyword rule matches and the model does not object: fill.
3. A keyword rule matches but the model gives it under 1% (under 50% for years of experience): amber, the user decides.
4. No rule matches and the model is at least 60% sure: fill. Work authorization, sponsorship, age, salary and diversity questions are the exception. The model alone never fills those; they turn amber.

## Results

Scored once on 60 companies that were not used for training or tuning. The real extension filled every question in Chromium with a complete made-up profile. **The labels are AI-assisted and not yet human-verified.**

- **Wrong-fill rate:** of the fields LazyForm filled, how many got something the question did not ask for.
- **Coverage:** of the questions the profile can answer, how many were filled correctly.

**All 1,664 test questions**

| Engine | Wrong fills | Wrong-fill rate (95% CI) | Coverage (95% CI) | Macro-F1 |
| --- | --- | --- | --- | --- |
| 1.1.0: regex rules only | 88 of 1010 | 8.7% (6.6 to 10.9) | 88.7% (86.3 to 90.9) | 0.735 |
| 1.2.0: rules + model (shipped) | 16 of 944 | 1.7% (0.8 to 2.7) | 89.2% (86.5 to 91.9) | 0.787 |
| model only | 13 of 938 | 1.4% (0.6 to 2.4) | 88.9% (86.1 to 91.8) | 0.804 |
| MiniLM only (not shipped) | 10 of 939 | 1.1% (0.5 to 1.7) | 89.3% (86.3 to 92.4) | 0.844 |
| rules + MiniLM (not shipped) | 56 of 999 | 5.6% (4.2 to 7.2) | 90.7% (88.2 to 93.0) | 0.798 |

**Only the 901 questions with wording never seen in development**

| Engine | Wrong fills | Wrong-fill rate (95% CI) | Coverage (95% CI) | Macro-F1 |
| --- | --- | --- | --- | --- |
| 1.1.0: regex rules only | 88 of 303 | 29.0% (23.2 to 34.4) | 70.5% (65.0 to 75.4) | 0.626 |
| 1.2.0: rules + model (shipped) | 16 of 235 | 6.8% (3.4 to 10.8) | 71.8% (65.7 to 78.0) | 0.688 |
| model only | 13 of 228 | 5.7% (2.5 to 9.5) | 70.5% (64.1 to 77.6) | 0.725 |
| MiniLM only (not shipped) | 10 of 229 | 4.4% (2.1 to 6.8) | 71.8% (64.8 to 79.6) | 0.780 |
| rules + MiniLM (not shipped) | 56 of 290 | 19.3% (15.0 to 24.2) | 76.7% (70.8 to 82.0) | 0.709 |

Change from 1.1.0 to 1.2.0 on all questions, 95% interval from resampling whole companies: wrong-fill rate down 4.9 to 9.1 points; coverage between 0.7 points lower and 2.0 points higher, so no clear change.

The model's top answer is right for 97.2% of questions, and its confidence is well calibrated (expected calibration error 0.010): when it says 0.99, it is right 99% of the time.

MiniLM (all-MiniLM-L6-v2, fine-tuned on four of the five development folds, tuned on the fifth) shows what a 90 MB transformer would add: 10 wrong fills instead of 13 when each works alone. "Rules + MiniLM" is not a fair comparison, because its single tuning fold chose a setting that never overrides the rules.

**First run and shipped version.** The first run of the test set gave 14 wrong fills of 940 (1.5%) and 89.4% coverage; it is kept in [`results_first_run.json`](results_first_run.json). An existing form test then showed that "Location (City)" was being left blank, because rule and model used two names for one fact. The fix filled five more test questions, four of which count as wrong because the box also asks for the state. Later, "Do you require a work permit?" was stopped from getting the "authorized to work" Yes. That mistake was seen in the test set, but the fix was made because development data showed the same one; it changed one test question. Nothing else in the matcher changed after the first run.

**Labels corrected after scoring.** An AI assistant re-read the 200-question review sample and the endings of all 204 long test questions, and corrected four labels. In all four, the deciding words come late in a long question. That moved 1.1.0 from 91 to 88 wrong fills and 1.2.0 from 17 to 16, and lowered 1.2.0's coverage from 89.5% to 89.2%. The model was not retrained. The first-run numbers above use the labels from before this correction. This was a second AI pass, not a human check.

**An earlier version failed.** Round 1 was scored on 42 other companies. It cut wrong fills from 10.7% to 2.5% but coverage fell from 90.2% to 89.1%, which broke the ship rule. Those companies then became training data, thresholds were chosen by cross-validation, and the 60 test companies above were collected fresh.

**The model alone does as well as rules plus model** on this test. The rules stay because the model alone would also be answering work-authorization, salary and diversity questions, which this design does not allow.

## Known failures

- "Will you require relocation?" is answered as if it asked "are you willing to relocate?".
- "Which city and state…?" gets the city only.
- "What is your current position at [this company]?" gets the current job title.
- Rare keys have only a few test questions each, so their individual scores mean little.
- English only. Questions in other scripts fall back to the keyword rules.
- Greenhouse questions only. Accuracy on Workday, Lever or company-built forms has not been measured.

## Reproduce

```bash
python ml/evaluate.py        # every number above, from hashes and outcomes in results.json (needs numpy)
python ml/parity.py --check && node ml/parity.mjs   # browser code = Python code
```

Retraining needs the question text, which is not in this repository:

```bash
pip install -r ml/requirements.txt
python ml/collect.py boards.txt questions.jsonl
python ml/collect.py boards_test.txt questions_test.jsonl
python ml/build_dataset.py
python ml/tune.py <1.1.0 extension folder> && python ml/train.py && python ml/parity.py
python ml/evaluate.py --run <1.1.0 extension folder>
```

Job boards change daily, so a new collection will not match the labelled set exactly. Unlabelled questions are skipped and counted.
