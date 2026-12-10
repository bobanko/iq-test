# Measure real question difficulty from collected results

Prerequisite for #20 (adaptive difficulty), see also `docs/difficulty.md`.

## Why

Adaptive mode needs to know which questions are harder. Today we only guess from the config. Three things make it non-trivial:

- **Variants.** Every config is generated from the seed, so two people see different variants of the same question type. Some variants may feel harder than others.
- **Small sample.** We don't have many results yet, and they are spread over many configs.
- **Junk runs.** Some people click through at random (IQ around 60, a few seconds per question). They tell us nothing about difficulty and pull every question toward "hard".

## What each result already has

`quiz-results` documents: `seed`, `stats` and `zAnswers`. For each question `zAnswers` holds `configName`, `isAnswered`, `isCorrect`, `selectedAnswerId`, `correctAnswerId` and `timeSpent` (tenths of a second). The seed lets us regenerate the exact variant a person saw.

## Plan

1. **Export.** A local script (Admin SDK or an export to JSON) that dumps all `quiz-results` into a flat table: one row per answer with `resultId`, `userId`, `configName`, `questionIndex`, `isAnswered`, `isCorrect`, `timeSpent`, plus the run's total score and time.
2. **Filter junk runs.** Mark a run as junk if any of these hold (thresholds to tune on the data):
   - median time per question under ~3 s;
   - accuracy at or below chance (1/6 with 6 answers) **and** fast;
   - most questions unanswered;
   - the same answer position picked almost every time.

   Keep only each user's first run, because repeats are memorised. Report how many runs survive.
3. **Difficulty per config.** On clean runs, for each `configName`: share correct (p-value), share skipped, median time, and the sample size n. Show a confidence interval (Wilson) so that n=12 isn't read as precise.
4. **Discrimination.** The correlation of each question with the total score of the rest of the test. Questions that strong players get wrong as often as weak ones are noise: candidates to rework or drop.
5. **Variants.** Where n allows, compare variants inside one config (the generator's parameters, rebuilt from the seed). If variants differ a lot, difficulty belongs to the variant, not to the config.
6. **Output.** A table (`docs/question-difficulty.md` or a JSON file) with config, p-value, CI, median time, discrimination and n. Rerun as data grows.

## Then, for #20

- With per-question difficulty: a simple staircase (right → harder, wrong → easier) or proper CAT on IRT (Rasch / 2PL).
- Scoring: with adaptive questions the raw correct count no longer means the same thing for everyone. The score becomes the ability estimate (θ) from IRT, mapped to IQ the same way we map the score today.
- Until there is enough clean data (rough rule: n ≥ 30–50 clean answers per config), keep the fixed test and keep collecting.

## Open questions

- Do we keep the full test for some users as a baseline once adaptive mode ships?
- Do we rebalance the fixed 40-question test with this data before adaptive mode exists?
