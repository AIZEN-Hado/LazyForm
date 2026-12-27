# How accurate is it?

[← Back to the README](../README.md)

LazyForm checks every keyword match with a small model trained on real application questions. To measure it, the extension filled **1,664 real questions from 60 companies** that were never used to build it:

| Engine | Wrong fills | Wrong-fill rate (95% CI) | Coverage (95% CI) | Macro-F1 |
| --- | --- | --- | --- | --- |
| 1.1.0: regex rules only | 88 of 1010 | 8.7% (6.6 to 10.9) | 88.6% (86.1 to 90.9) | 0.735 |
| **1.3.0: rules + model (shipped)** | 16 of 958 | 1.7% (0.8 to 2.7) | 90.5% (88.0 to 92.8) | 0.795 |
| For reference: MiniLM, a 90 MB transformer | 10 of 952 | 1.1% (0.4 to 1.7) | 90.5% (87.7 to 93.2) | 0.847 |

- **Wrong-fill rate** is the number that matters most: a wrong answer on a job application is worse than a blank one.
- **Coverage** rose by about 2 points, but that gain comes from fixes made after looking at test questions, so treat it as optimistic.
- Common fields such as name and email were already right. The gain is on unusual wording, where wrong fills fell from 29.0% to 6.7%.

| Question | 1.1 | Now |
| --- | --- | --- |
| Are you authorized to work in the US **without sponsorship**? | No ✗ | Yes ✓ |
| What is your experience with email marketing? | your email address ✗ | left for you |
| Which state-of-the-art tools have you used? | your state ✗ | left for you |
| How many years of **Kubernetes** experience do you have? | your total years ✗ | left for you |
| Do you **require** a work permit or visa? | Yes ✗ | left for you |

**Read these numbers with care.** The new answers about past employers, non-competes, relatives and job country are not part of this score. The labels are AI-assisted and re-checked by AI, but no person has verified them yet. All questions come from Greenhouse forms, so other job sites are unmeasured. It still makes mistakes: for example, "Will you require relocation?" is answered as if it asked whether you are willing to relocate. Check your answers before you submit. The [model card](../ml/MODEL_CARD.md) has the method, the failures and an earlier version that didn't pass; the [dataset card](../ml/data/DATASET_CARD.md) covers the data.

```bash
npm run test:model   # recomputes these numbers and checks browser and Python agree (needs Python + numpy)
```
