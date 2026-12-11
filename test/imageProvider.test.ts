import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cosineSimilarity,
  imageSimilarityProvider,
} from "../src/matching/imageProvider";
import type { FeatureVector } from "../src/matching/featureExtractor";

const vec = (image: string | null): FeatureVector =>
  ({ image }) as FeatureVector;

test("cosineSimilarity is 1 for identical vectors", () => {
  assert.equal(cosineSimilarity([1, 2, 3], [1, 2, 3]), 1);
});

test("cosineSimilarity is 0 for orthogonal vectors", () => {
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
});

test("cosineSimilarity clamps negatives to 0", () => {
  assert.equal(cosineSimilarity([1, 0], [-1, 0]), 0);
});

test("cosineSimilarity is null on length mismatch or a zero vector", () => {
  assert.equal(cosineSimilarity([1, 2], [1, 2, 3]), null);
  assert.equal(cosineSimilarity([], []), null);
  assert.equal(cosineSimilarity([0, 0], [1, 2]), null);
});

test("missing images short-circuit to null without touching the database", async () => {
  assert.equal(await imageSimilarityProvider(vec(null), vec("/api/photo/x")), null);
  assert.equal(await imageSimilarityProvider(vec("/api/photo/x"), vec(null)), null);
  assert.equal(await imageSimilarityProvider(vec(null), vec(null)), null);
});

test("a non-photo URL degrades to null instead of throwing", async () => {
  assert.equal(
    await imageSimilarityProvider(vec("/uploads/not-an-id.jpg"), vec("/uploads/x.jpg")),
    null,
  );
});
