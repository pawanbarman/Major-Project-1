import { test } from "node:test";
import assert from "node:assert/strict";
import {
  scoreWithEngine,
  type EngineScoreInput,
} from "../src/matching/fallback";

const reference = (overrides: Partial<EngineScoreInput> = {}): EngineScoreInput => ({
  id: "R1",
  type: "lost",
  title: "black earbuds",
  description: "left in the library",
  category: "electronics",
  location: "Main Library",
  dateLostOrFound: "2024-01-01T00:00:00.000Z",
  ...overrides,
});

const candidate = (
  id: string,
  overrides: Partial<EngineScoreInput> = {},
): EngineScoreInput => ({
  id,
  type: "found",
  title: "black earbuds",
  description: "found in the library",
  category: "electronics",
  location: "Main Library",
  dateLostOrFound: "2024-01-01T00:00:00.000Z",
  ...overrides,
});

test("returns an empty map with nothing to score", () => {
  assert.equal(scoreWithEngine([], []).size, 0);
  assert.equal(scoreWithEngine([reference()], []).size, 0);
  assert.equal(scoreWithEngine([], [candidate("F1")]).size, 0);
});

test("scores opposite-type candidates", () => {
  const scores = scoreWithEngine([reference()], [candidate("F1")]);
  assert.equal(scores.size, 1);
  assert.ok((scores.get("F1") ?? 0) > 0);
  assert.ok((scores.get("F1") ?? 1) <= 1);
});

test("skips same-type candidates", () => {
  const scores = scoreWithEngine(
    [reference()],
    [candidate("F1", { type: "lost" })],
  );
  assert.equal(scores.size, 0);
});

test("keeps each candidate's best score across references", () => {
  const good = reference();
  const weak = reference({
    title: "unrelated umbrella",
    category: "keys",
    location: "Cafeteria",
  });
  const onlyCand = [candidate("F1")];

  const best = scoreWithEngine([weak, good], onlyCand).get("F1");
  const fromGood = scoreWithEngine([good], onlyCand).get("F1");
  const fromWeak = scoreWithEngine([weak], onlyCand).get("F1");

  assert.equal(best, fromGood);
  assert.ok((best ?? 0) > (fromWeak ?? 0));
});
