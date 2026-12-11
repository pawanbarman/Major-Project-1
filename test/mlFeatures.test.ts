import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extractAttributes,
  jaccard,
  overlap,
  attrSim,
  enumSim,
  locationSim,
  timeSim,
  buildPairFeatures,
  ML_FEATURE_ORDER,
  TITLE_STOP,
} from "../src/matching/mlFeatures";

const close = (actual: number, expected: number) =>
  assert.ok(
    Math.abs(actual - expected) < 1e-9,
    `expected ${expected}, got ${actual}`,
  );

test("extractAttributes finds color, model, condition, unique feature, and size", () => {
  assert.deepEqual(
    extractAttributes("Galaxy S24 black case", "like new, engraved initials, 16gb"),
    {
      color: "black",
      brand: null,
      model: "s24",
      unique_feature: "engraved",
      condition: "like new",
      size: "16gb",
    },
  );
});

test("extractAttributes finds a brand and ignores letter-only model tokens", () => {
  const attrs = extractAttributes("JBL earbuds", "black found");
  assert.equal(attrs.brand, "jbl");
  assert.equal(attrs.model, null);
  assert.equal(attrs.color, "black");
});

test("extractAttributes reads a word size when no unit size is present", () => {
  assert.equal(extractAttributes("", "size large please").size, "large");
});

test("overlap uses the smaller token set and strips stop words for titles", () => {
  close(overlap("Golden ear buds", "Firebolt ear buds", TITLE_STOP), 2 / 3);
  close(overlap("Lost black earbuds", "Found black earbuds", TITLE_STOP), 1);
});

test("jaccard is the plain union measure", () => {
  close(jaccard("left in the library", "found in the library"), 3 / 5);
});

test("attrSim is neutral without both sides, containment otherwise", () => {
  assert.equal(attrSim(null, null), 0.5);
  assert.equal(attrSim("jbl", null), 0.5);
  assert.equal(attrSim("jbl", "jbl"), 1);
  assert.equal(attrSim("jbl", "jbl tune"), 1);
  assert.equal(attrSim("jbl", "bose"), 0);
});

test("enumSim is neutral only when both are absent", () => {
  assert.equal(enumSim(null, null), 0.5);
  assert.equal(enumSim("electronics", "electronics"), 1);
  assert.equal(enumSim("electronics", "keys"), 0);
  assert.equal(enumSim("electronics", null), 0);
});

test("locationSim falls back to overlap for free-text locations", () => {
  close(locationSim("train upper seat", "in a train seat"), 2 / 3);
  assert.equal(locationSim(null, "Cafeteria"), 0.5);
});

test("timeSim decays over two weeks and is neutral when unknown", () => {
  const base = "2024-01-01T00:00:00.000Z";
  const plus = (days: number) =>
    new Date(Date.parse(base) + days * 86_400_000).toISOString();
  assert.equal(timeSim(base, base), 1);
  close(timeSim(plus(7), base), 2 / 3);
  assert.equal(timeSim(plus(14), base), 0.5);
  assert.equal(timeSim(null, base), 0.5);
  assert.equal(timeSim("not a date", base), 0.5);
});

test("buildPairFeatures returns the 11 ML features in metadata order", () => {
  const features = buildPairFeatures(
    {
      category: "electronics",
      title: "Golden ear buds",
      description: "left in the library",
      location: "train upper seat",
      date: "2024-01-01T00:00:00.000Z",
    },
    {
      category: "electronics",
      title: "Firebolt ear buds",
      description: "found in the library",
      location: "in a train seat",
      date: "2024-01-01T00:00:00.000Z",
    },
  );

  assert.deepEqual(Object.keys(features), [...ML_FEATURE_ORDER]);
  assert.equal(features.category_similarity, 1);
  close(features.title_similarity, 2 / 3);
  close(features.description_similarity, 3 / 5);
  close(features.location_similarity, 2 / 3);
  assert.equal(features.time_similarity, 1);
  assert.equal(features.model_similarity, 0.5);
});
