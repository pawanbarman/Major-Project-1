import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCandidateQuery } from "../src/matching/candidateFinder";

test("a lost source looks for open found posts", () => {
  assert.deepEqual(
    buildCandidateQuery({ type: "lost", poster: "abc" }),
    { type: "found", status: "open", poster: { $ne: "abc" } },
  );
});

test("a found source looks for open lost posts", () => {
  assert.deepEqual(
    buildCandidateQuery({ type: "found", poster: "abc" }),
    { type: "lost", status: "open", poster: { $ne: "abc" } },
  );
});

test("a populated poster is normalised to its id", () => {
  assert.deepEqual(
    buildCandidateQuery({ type: "lost", poster: { _id: "xyz", name: "A" } }),
    { type: "found", status: "open", poster: { $ne: "xyz" } },
  );
});

test("a missing poster drops the exclusion", () => {
  assert.deepEqual(
    buildCandidateQuery({ type: "lost" }),
    { type: "found", status: "open" },
  );
});
