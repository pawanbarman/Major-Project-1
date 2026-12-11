import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalize,
  tokenize,
  hasValue,
  calculateTextSimilarity,
  calculateFieldSimilarity,
  calculateLocationSimilarity,
  calculateDateSimilarity,
} from "../src/matching/similarity";

test("normalize lowercases, trims, and strips punctuation to single spaces", () => {
  assert.equal(normalize("Hello, World"), "hello world");
  assert.equal(normalize("  Mixed__CASE  "), "mixed case");
});

test("tokenize splits the normalized string and drops empties", () => {
  assert.deepEqual(tokenize("Hello, World!"), ["hello", "world"]);
  assert.deepEqual(tokenize("   "), []);
});

test("hasValue rejects null, undefined, and blank strings", () => {
  assert.equal(hasValue(null), false);
  assert.equal(hasValue(undefined), false);
  assert.equal(hasValue(""), false);
  assert.equal(hasValue("   "), false);
  assert.equal(hasValue("ok"), true);
});

test("calculateTextSimilarity is null when either side has no value", () => {
  assert.equal(calculateTextSimilarity(null, "x"), null);
  assert.equal(calculateTextSimilarity("x", undefined), null);
  assert.equal(calculateTextSimilarity("", "x"), null);
  assert.equal(calculateTextSimilarity("!!!", "x"), null);
});

test("calculateTextSimilarity returns 1 for equal normalized strings", () => {
  assert.equal(calculateTextSimilarity("New York", "new  york"), 1);
});

test("calculateTextSimilarity is Jaccard over unique token sets", () => {
  assert.equal(calculateTextSimilarity("apple banana", "banana cherry"), 1 / 3);
  assert.equal(calculateTextSimilarity("a a b", "a b b"), 1);
  assert.equal(calculateTextSimilarity("a b c", "d e f"), 0);
});

test("field and location similarity are the text function", () => {
  assert.equal(calculateFieldSimilarity, calculateTextSimilarity);
  assert.equal(calculateLocationSimilarity, calculateTextSimilarity);
});

const base = Date.parse("2024-01-01T00:00:00Z");
const at = (hours: number) => new Date(base + hours * 3_600_000);

test("calculateDateSimilarity buckets on absolute hour difference", () => {
  assert.equal(calculateDateSimilarity(at(0), at(0)), 1);
  assert.equal(calculateDateSimilarity(at(1), at(0)), 1);
  assert.equal(calculateDateSimilarity(at(2), at(0)), 0.8);
  assert.equal(calculateDateSimilarity(at(6), at(0)), 0.8);
  assert.equal(calculateDateSimilarity(at(7), at(0)), 0.6);
  assert.equal(calculateDateSimilarity(at(12), at(0)), 0.6);
  assert.equal(calculateDateSimilarity(at(13), at(0)), 0.4);
  assert.equal(calculateDateSimilarity(at(24), at(0)), 0.4);
  assert.equal(calculateDateSimilarity(at(25), at(0)), 0.2);
  assert.equal(calculateDateSimilarity(at(48), at(0)), 0.2);
  assert.equal(calculateDateSimilarity(at(49), at(0)), 0);
});

test("calculateDateSimilarity is null on missing or invalid dates", () => {
  assert.equal(calculateDateSimilarity(null, at(0)), null);
  assert.equal(calculateDateSimilarity(undefined, at(0)), null);
  assert.equal(calculateDateSimilarity("not a date", at(0)), null);
  assert.equal(calculateDateSimilarity(at(0), "nope"), null);
});
