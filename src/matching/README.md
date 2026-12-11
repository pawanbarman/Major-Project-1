# Rule-based matching engine

A deterministic, metadata-first matcher used as the app's fallback when the
Python ML service cannot score. It has no training, no randomness, and no
network dependency of its own, so the same two posts always score the same.

## When it runs

`src/lib/match.ts` scores the feed by trying the ML service first. If
`ML_SERVICE_URL` is unset, or any `/score` call fails, `scoreFeed` falls back
to `scoreWithEngine` here — so "Potential match" badges survive an ML outage.
The preview route `GET /api/reports/[id]/matches` always scores with this
engine. There is no separate on/off switch: matching is always available.

## Pipeline

1. `adapters.ts` — maps a post onto the engine's `MatchReport` shape (plain
   category/location labels, ISO date) and fills the attribute fields
   (`color`, `brand`, `model`, `uniqueFeatures`, `condition`, `size`) by
   scanning the title and description with `extractAttributes`.
2. `featureExtractor.ts` — flattens a `MatchReport` into a `FeatureVector`
   whose twelve weighted fields sum to `1.0` (`FEATURE_FIELDS`). Missing
   values stay `null`.
3. `ruleBasedMatcher.ts` — `compareFeatureVectors(lost, found, { imageSimilarity })`
   compares each field and returns `{ score, confidence, evidence, summary }`.

`similarity.ts` holds the shared text helpers (`normalize`, `tokenize`) and the
rule-engine comparisons: Jaccard over token sets for text, fixed hour buckets
for dates, `null` when either side is missing.

## Scoring rules

- **Missing evidence is excluded**, not penalised: a field that is `null` on
  either side drops out of the weighted denominator, so a sparse post is not
  punished for what it never claimed. A one-sided value is reported as
  `missing` in the evidence.
- **Contradictions cost more than silence.** A strict disagreement on
  `category`, `color`, `brand`, `model`, `condition`, or `size` scores `-0.5`
  for that field (`CONTRADICTION_FACTOR`).
- **Text fields** (title, description) match at `>= 0.9` similarity, partially
  at `>= 0.4`, and are otherwise a low partial.
- **Image evidence is optional and off by default.** Pass a number `0..1` via
  `imageSimilarity`; when it is `null` the image field is reported `missing`
  and simply excluded. The preview route supplies it through
  `imageProvider.ts`, which returns `null` when either side has no photo or the
  ML service is down.
- **Coverage scaling.** If the matched evidence's total weight is below `0.1`,
  the score is scaled down to that weight so a single weak field cannot claim a
  confident match.
- The final `score` is clamped to `[0, 1]` and rounded to 4 decimal places.

## Scale and confidence

Internally everything is `[0, 1]`. Scores are converted to `0–100`
(`Math.round(score * 100)`) only for storage (`Match.score`) and display (the
badge). `scoreToConfidence` grades a score: `>= 0.70` is `high`, `>= 0.40` is
`medium`, otherwise `low`. The UI's `MATCH_PCT_THRESHOLD` (default `40`) is a
separate, stricter display gate.

## Ranking and persistence

- `candidateFinder.ts` — opposite `type`, `status: "open"`, poster excluded,
  poster populated.
- `ranking.ts` — `rankMatches` with a two-worker pool, a per-operation promise
  memo, and a single wall-clock deadline
  (`LOSTFOUND_ML_MATCHING_DEADLINE_MS`, default `5000`). Image calls that
  overrun the budget or throw resolve to `null` and the candidate is still
  scored metadata-only. Results sort by score descending.
- `matchingService.ts` — `findMatches` persists pairs at or above
  `PERSISTENCE_THRESHOLD` (`0.6`) and skips pairs already stored; storage is
  idempotent via `Match`'s unique compound index. `getMatchesForUser` recomputes
  evidence from the live posts (image excluded) and strips `privateDetails`.

There is no `communityId` (single campus) and no `Report`/`Item` collection:
the spec's "Report" vocabulary is mapped onto the app's `Post` through
`adapters.ts`.

## Tests

`npm test` runs the `node:test` suites under `test/` (through `tsx`) and needs
no database or ML service.
