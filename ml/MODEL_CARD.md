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
| 1.1.0: regex rules only | 88 of 1010 | 8.7% (6.6 to 10.9) | 88.6% (86.1 to 90.9) | 0.735 |
| 1.3.0: rules + model (shipped) | 16 of 958 | 1.7% (0.8 to 2.7) | 90.5% (88.0 to 92.8) | 0.795 |
| model only | 13 of 951 | 1.4% (0.6 to 2.4) | 90.1% (87.6 to 92.8) | 0.807 |
| MiniLM only (not shipped) | 10 of 952 | 1.1% (0.4 to 1.7) | 90.5% (87.7 to 93.2) | 0.847 |
| rules + MiniLM (not shipped) | 56 of 1013 | 5.5% (4.1 to 7.1) | 91.9% (89.8 to 93.9) | 0.806 |

**Only the 901 questions with wording never seen in development**

| Engine | Wrong fills | Wrong-fill rate (95% CI) | Coverage (95% CI) | Macro-F1 |
| --- | --- | --- | --- | --- |
| 1.1.0: regex rules only | 88 of 303 | 29.0% (23.2 to 34.4) | 70.3% (64.9 to 75.2) | 0.626 |
| 1.3.0: rules + model (shipped) | 16 of 239 | 6.7% (3.3 to 10.7) | 72.9% (67.1 to 78.5) | 0.705 |
| model only | 13 of 231 | 5.6% (2.5 to 9.4) | 71.2% (65.4 to 78.0) | 0.734 |
| MiniLM only (not shipped) | 10 of 232 | 4.3% (2.0 to 6.8) | 72.5% (66.2 to 79.8) | 0.789 |
| rules + MiniLM (not shipped) | 56 of 294 | 19.0% (14.7 to 23.9) | 77.8% (72.4 to 82.8) | 0.725 |

Change from 1.1.0 to 1.3.0 on all questions, 95% interval from resampling whole companies: wrong-fill rate down 5.0 to 9.1 points; coverage up 0.6 to 3.2 points. The coverage gain comes from the 1.3.0 option fixes described below, which were made after looking at test questions, so treat it as optimistic.

The model's top answer is right for 97.2% of questions, and its confidence is well calibrated (expected calibration error 0.010): when it says 0.99, it is right 99% of the time.

MiniLM (all-MiniLM-L6-v2, fine-tuned on four of the five development folds, tuned on the fifth) shows what a 90 MB transformer would add: 10 wrong fills instead of 13 when each works alone. "Rules + MiniLM" is not a fair comparison, because its single tuning fold chose a setting that never overrides the rules.

**First run and shipped version.** The first run of the test set gave 14 wrong fills of 940 (1.5%) and 89.4% coverage; it is kept in [`results_first_run.json`](results_first_run.json). An existing form test then showed that "Location (City)" was being left blank, because rule and model used two names for one fact. The fix filled five more test questions, four of which count as wrong because the box also asks for the state. Later, "Do you require a work permit?" was stopped from getting the "authorized to work" Yes. That mistake was seen in the test set, but the fix was made because development data showed the same one; it changed one test question. Nothing else in the matcher changed after the first run.

**Labels corrected after scoring.** An AI assistant re-read the 200-question review sample and the endings of all 204 long test questions, and corrected four labels. In all four, the deciding words come late in a long question. That moved 1.1.0 from 91 to 88 wrong fills and 1.2.0 from 17 to 16, and lowered 1.2.0's coverage from 89.5% to 89.2%. The model was not retrained. The first-run numbers above use the labels from before this correction. This was a second AI pass, not a human check.

**Changes in 1.3.0.** The model and thresholds are the same as in 1.2.0, which scored 16 of 944 wrong (1.7%) and 89.2% coverage. Trying the new answers on the collected questions showed two option mistakes, now fixed. "Female" was not matched to "Woman". "Asian" picked "East Asian" on forms that split the group, and **this benchmark had counted that as correct, because it checks which profile entry was used and not which option was picked**. Such questions are now left to the user unless they saved a specific group; the benchmark profile has one. Two "Are you an EU citizen?" labels now also accept the new citizenship answer.

**Not measured by the benchmark.** Version 1.3.0 also answers whether you worked at the company before, non-compete, relatives, citizenship and country-specific sponsorship questions. These are rules, not model output, and the test labels don't cover them. An AI assistant read every answer they gave on the 5,824 collected questions with a made-up profile, fixed the wrong ones, and found none wrong afterwards. That is a check on questions the rules were tuned on, not an accuracy estimate.

**An earlier version failed.** Round 1 was scored on 42 other companies. It cut wrong fills from 10.7% to 2.5% but coverage fell from 90.2% to 89.1%, which broke the ship rule. Those companies then became training data, thresholds were chosen by cross-validation, and the 60 test companies above were collected fresh.

**The model alone does as well as rules plus model** on this test. The rules stay because the model alone would also be answering work-authorization, salary and diversity questions, which this design does not allow.

## Known failures

- "Will you require relocation?" is answered as if it asked "are you willing to relocate?".
- "Which city and state…?" gets the city only.
- "What is your current position at [this company]?" gets the current job title.
- The score checks which profile entry was used, not whether the best option in a list was picked.
- Rare keys have only a few test questions each, so their individual scores mean little.
- English only. Questions in other scripts fall back to the keyword rules.
- Greenhouse questions only. Accuracy on Workday, Lever or company-built forms has not been measured.

## Drafted answers

Version 1.4.0 adds two small networks for long questions. They're separate from the matcher above.

**Question network** (`extension/story/essay-model.js`). Three small networks of 64 units, averaged, reading words and word pairs. It sorts a question into ten kinds (challenge, project, ownership, why, and so on) or `none`. Trained on 222 collected questions plus examples written with AI help.

| Test | Questions | Given a kind | Of those, wrong | Answerable questions found |
| --- | --- | --- | --- | --- |
| Collected questions from companies not used in training | 83 | 37 | 6 (16.2%) | 58.5% |
| Classic interview questions, hand-written | 32 | 21 | 3 (14.3%) | 64.3% |

A plain linear model did about as well in cross-validation. The labels were written by an AI assistant and not checked by a person, and the test sets are small.

**Your network** (trained by `extension/story/net.js` in the user's browser). One layer of 24 units learns which job or project a piece of text belongs to, from the user's own lines and word meanings from [potion-base-2M](https://huggingface.co/minishlab/potion-base-2M). Tested on four made-up people:

| Picks the right job or project | Same words as the resume (33) | Different words (16) |
| --- | --- | --- |
| Matching words | 29 | 0 |
| Closest meaning, no training | 32 | 9 |
| Your network alone | 31 | 9 |
| **Network and closest meaning together (the idea the writer uses)** | **32** | **10** |

Training on one person's material adds little over ready-made word meanings. One setting was changed after seeing these cases, and the cut-off for "nothing in the story covers this" was chosen on them, so expect somewhat worse results on real people. 1 of 16 questions about things the person never did still got a draft.

**The writing** is not generated by a network. A network trained from scratch on one resume was tried first and wrote gibberish, and a small ready-made language model (Qwen2.5 0.5B) added facts that weren't there. So answers are assembled from the user's own lines by rules in `extension/story/write.js`. In 65 test drafts, none contained a number or name that wasn't in the material.

## Company answers

If the user switches it on, LazyForm can ask a hosted model with the user's own API key: OpenAI, Claude, Gemini, OpenRouter, Groq, xAI, Mistral, DeepSeek, or any service or local model that accepts OpenAI's format. The model gets the user's whole background without contact details (`extension/story/background.js`). LazyForm doesn't train or ship that model. Its own parts are the matching and the check on what comes back.

**Matching** (`extension/story/company.js`). Each thing a job asks for is compared with each line of the user's story by word meaning, at a cut-off of 0.5. On four made-up people and 47 requirements written with AI help:

| | Count |
| --- | --- |
| Can be met, right line found | 19 of 27 |
| Can be met, wrong line | 0 |
| Can be met, missed | 8 |
| Can't be met, claimed anyway | 0 of 20 |

The cut-off was chosen on these cases, so expect somewhat worse results on real people.

**The check** (`problem` in `extension/story/ai.js`). Rules, not a model. It turns down numbers and names that aren't in the facts, skills only the job post mentions, rows of general claims, and stock phrases. All 20 invented and 13 honest answers in `ml/answer_check.mjs` are judged correctly, but the rules were adjusted until they were, so that isn't an accuracy figure. Two small models (Qwen3 0.6B and Qwen2.5 1.5B) were given real job posts to find gaps. Bent facts still get through, such as "under 1 second" turned into "just over 1 second".

**Not measured:** the quality of answers from any of these models. No request has been made with a real key yet.

## Reproduce

```bash
python ml/evaluate.py        # every number above, from hashes and outcomes in results.json (needs numpy)
python ml/parity.py --check && node ml/parity.mjs   # browser code = Python code
node ml/essay_parity.mjs && node ml/story_eval.mjs --show   # drafted answers
node ml/company_eval.mjs --show && node ml/answer_check.mjs   # company answers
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
