import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compareFeatureVectors,
  scoreToConfidence,
} from "../src/matching/ruleBasedMatcher";
import type { FeatureVector } from "../src/matching/featureExtractor";

const vec = (overrides: Partial<FeatureVector>): FeatureVector => ({
  category: null,
  title: null,
  description: null,
  color: null,
  brand: null,
  model: null,
  uniqueFeatures: null,
  condition: null,
  size: null,
  location: null,
  time: null,
  image: null,
  ...overrides,
});

test("scoreToConfidence uses the 0.70 and 0.40 boundaries", () => {
  assert.equal(scoreToConfidence(0.7), "high");
  assert.equal(scoreToConfidence(0.69), "medium");
  assert.equal(scoreToConfidence(0.4), "medium");
  assert.equal(scoreToConfidence(0.39), "low");
});

test("identical reports score 1 with high confidence", () => {
  const a = vec({
    category: "electronics",
    title: "black earbuds",
    description: "left in library",
    color: "black",
    brand: "jbl",
    model: "s24",
    uniqueFeatures: "engraved initials",
    condition: "like new",
    size: "16gb",
    location: "Main Library",
    time: "2024-01-01T00:00:00.000Z",
    image: "http://x/1.jpg",
  });

  const result = compareFeatureVectors(a, { ...a }, { imageSimilarity: 1 });

  assert.equal(result.score, 1);
  assert.equal(result.confidence, "high");
  assert.ok(result.summary.includes("Same Category"));
  assert.ok(result.summary.includes("Similar Title"));
});

test("a strict contradiction applies the -0.5 factor", () => {
  const a = vec({ category: "electronics", color: "black" });
  const b = vec({ category: "electronics", color: "blue" });

  const result = compareFeatureVectors(a, b, {});

  assert.equal(result.evidence.color.status, "contradictory");
  assert.deepEqual(result.evidence.color.contradictory, ["blue"]);
  assert.equal(result.score, 0.4);
  assert.ok(result.summary.includes("Color: black vs blue"));
});

test("missing fields are excluded from the denominator", () => {
  const result = compareFeatureVectors(
    vec({ category: "electronics" }),
    vec({ category: "electronics" }),
    {},
  );

  assert.equal(result.score, 1);
  assert.equal(result.evidence.description.status, "missing");
  assert.deepEqual(result.evidence.description.missing, []);
});

test("a one-sided field is missing with its label", () => {
  const result = compareFeatureVectors(
    vec({ category: "electronics", color: "black" }),
    vec({ category: "electronics" }),
    {},
  );

  assert.equal(result.evidence.color.status, "missing");
  assert.deepEqual(result.evidence.color.missing, ["Color"]);
  assert.ok(result.summary.includes("Color"));
});

test("coverage scales a lone field whose weight is below 0.1", () => {
  const titleOnly = compareFeatureVectors(
    vec({ title: "black earbuds" }),
    vec({ title: "black earbuds" }),
    {},
  );
  assert.equal(titleOnly.evidence.title.status, "match");
  assert.equal(titleOnly.score, 0.8);

  const categoryOnly = compareFeatureVectors(
    vec({ category: "electronics" }),
    vec({ category: "electronics" }),
    {},
  );
  assert.equal(categoryOnly.score, 1);
});

test("the score is clamped and rounded to 4 dp", () => {
  const clamped = compareFeatureVectors(
    vec({ category: "electronics" }),
    vec({ category: "keys" }),
    {},
  );
  assert.equal(clamped.score, 0);

  const rounded = compareFeatureVectors(
    vec({ category: "electronics", description: "apple" }),
    vec({ category: "electronics", description: "apple banana cherry" }),
    {},
  );
  assert.equal(rounded.score, 0.7778);
});

test("the image field is missing and excluded without a similarity", () => {
  const result = compareFeatureVectors(
    vec({ title: "x", image: "http://x/a.jpg" }),
    vec({ title: "x", image: "http://x/b.jpg" }),
    {},
  );

  assert.equal(result.evidence.image.status, "missing");
  assert.equal(result.evidence.image.similarity, null);
});

test("a supplied image similarity is included and graded", () => {
  const a = vec({ title: "x", image: "http://x/a.jpg" });
  const b = vec({ title: "x", image: "http://x/b.jpg" });

  const partial = compareFeatureVectors(a, b, { imageSimilarity: 0.88 });
  assert.equal(partial.evidence.image.status, "partial");
  assert.equal(partial.evidence.image.similarity, 0.88);

  const match = compareFeatureVectors(a, b, { imageSimilarity: 0.95 });
  assert.equal(match.evidence.image.status, "match");
  assert.deepEqual(match.evidence.image.matching, ["http://x/a.jpg"]);

  const withoutImage = compareFeatureVectors(
    vec({ category: "electronics" }),
    vec({ category: "keys" }),
    {},
  );
  const withImage = compareFeatureVectors(
    vec({ category: "electronics" }),
    vec({ category: "keys" }),
    { imageSimilarity: 0.88 },
  );
  assert.equal(withoutImage.score, 0);
  assert.ok(withImage.score > 0);
});

test("uniqueFeatures reports matching and missing tokens", () => {
  const result = compareFeatureVectors(
    vec({ uniqueFeatures: "engraved, initials, sticker" }),
    vec({ uniqueFeatures: "engraved, initials" }),
    {},
  );

  const evidence = result.evidence.uniqueFeatures;
  assert.equal(evidence.status, "partial");
  assert.deepEqual([...evidence.matching].sort(), ["engraved", "initials"]);
  assert.deepEqual(evidence.missing, ["sticker"]);
});
