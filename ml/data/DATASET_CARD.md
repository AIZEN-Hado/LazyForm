# Dataset card: job-application questions

| | Companies | Questions | Different wordings |
| --- | :---: | :---: | :---: |
| Development (training and 5-fold tuning) | 155 | 4,160 | 2,268 |
| Test | 60 | 1,664 | 992 |

901 of the 1,664 test questions use wording that never appears in development.

**Source.** Public application forms from the [Greenhouse Job Board API](https://developers.greenhouse.io/job-board.html), up to six jobs per company, collected in December 2026. Only the question, the type of field and the answer choices were kept. There are no applicants, answers or job descriptions in it.

**What is published.** `labels.csv` holds a hash of each question and its label. The question text is not in this repository, because the API documentation is public but gives no licence to republish the content. `collect.py` fetches current questions for anyone who wants to repeat the work.

**Labels.** Each label is the profile entry that answers the question, or `other`. `a|b` means either is acceptable, and the first is used for training. An AI assistant wrote the labels by reading the questions. They were not derived from what the keyword rules output. An AI assistant later re-read a 200-question sample and the endings of all 204 long test questions, and corrected four labels. Two citizenship labels were widened for version 1.3.0. **No person has checked them yet.**

**Split.** By company. The test companies were picked by hash from a separate list, and no company is in both sets.

**Limits.**
- The labeller read the test questions before the model and rules were final. The rule for "years of" questions and all thresholds were chosen from development data only, but the test was not blind in the strictest sense.
- Greenhouse only, mostly US technology companies, mostly English.
- Company names are replaced by `[company]`, but some short forms and product names remain in the text used for training.

**Long questions.** `essay_labels.csv` sorts 305 of the collected questions (222 for development, 83 for testing; a few appear twice in the file) by the kind of answer they want, for drafted answers. Same method: hashes only, labelled by an AI assistant before any training, not checked by a person. The interview questions and resume lines in `ml/essay_seeds.py` and the people in `ml/story_cases.mjs` are invented.
