import { test } from "node:test";
import assert from "node:assert/strict";
import { toMatchReport } from "../src/matching/adapters";
import { extractFeatureVector } from "../src/matching/featureExtractor";

test("maps a flat MatchCandidate-shaped input", () => {
  const report = toMatchReport({
    title: "Golden ear buds",
    description: "left in the library",
    category: "electronics",
    location: "train upper seat",
    date: "2024-01-01T00:00:00.000Z",
  });

  assert.equal(report.item.category, "Electronics");
  assert.equal(report.item.title, "Golden ear buds");
  assert.equal(report.item.description, "left in the library");
  assert.equal(report.item.imageUrl, null);
  assert.equal(report.item.model, null);
  assert.equal(report.location, "train upper seat");
  assert.equal(report.dateTime, "2024-01-01T00:00:00.000Z");
});

test("maps a flat Post-shaped input and enriches attributes from text", () => {
  const report = toMatchReport({
    title: "Galaxy S24 black case",
    description: "like new, engraved initials, 16gb",
    category: "electronics",
    location: "Other",
    customLocation: "Roof garden",
    dateLostOrFound: new Date("2024-01-01T10:00:00Z"),
    photoUrl: "/api/photo/abc",
  });

  assert.equal(report.item.imageUrl, "/api/photo/abc");
  assert.equal(report.item.color, "black");
  assert.equal(report.item.model, "s24");
  assert.equal(report.item.condition, "like new");
  assert.equal(report.item.size, "16gb");
  assert.equal(report.item.uniqueFeatures, "engraved");
  assert.equal(report.location, "Roof garden");
  assert.equal(report.dateTime, "2024-01-01T10:00:00.000Z");
});

test("resolves a custom 'other' category to its label", () => {
  const report = toMatchReport({
    title: "Violin",
    category: "other",
    customCategory: "Musical instruments",
    location: "Main Library",
  });

  assert.equal(report.item.category, "Musical instruments");
});

test("the adapter output feeds extractFeatureVector with enriched values", () => {
  const vector = extractFeatureVector(
    toMatchReport({
      title: "Galaxy S24 black case",
      description: "like new, engraved initials, 16gb",
      category: "electronics",
      location: "Cafeteria",
      dateLostOrFound: new Date("2024-01-01T10:00:00Z"),
      photoUrl: "/api/photo/abc",
    }),
  );

  assert.equal(vector.category, "Electronics");
  assert.equal(vector.color, "black");
  assert.equal(vector.model, "s24");
  assert.equal(vector.condition, "like new");
  assert.equal(vector.size, "16gb");
  assert.equal(vector.image, "/api/photo/abc");
  assert.equal(vector.location, "Cafeteria");
  assert.equal(vector.time, "2024-01-01T10:00:00.000Z");
});
