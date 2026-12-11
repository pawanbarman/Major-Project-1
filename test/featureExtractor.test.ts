import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extractFeatureVector,
  FEATURE_FIELDS,
} from "../src/matching/featureExtractor";

test("FEATURE_FIELDS is the ordered 12-field set with weights summing to 1", () => {
  assert.equal(FEATURE_FIELDS.length, 12);
  const sum = FEATURE_FIELDS.reduce((total, field) => total + field.weight, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9);
});

test("fully populated report maps every key from its source", () => {
  const vector = extractFeatureVector({
    item: {
      category: "electronics",
      title: "Black earbuds",
      description: "Left them in the library",
      color: "black",
      brand: "JBL",
      model: "Tune 510BT",
      uniqueFeatures: "engraved initials",
      condition: "like new",
      size: "medium",
      imageUrl: "https://example.test/photo.jpg",
    },
    location: "Main Library",
    dateTime: "2024-01-01T10:00:00.000Z",
  });

  assert.deepEqual(vector, {
    category: "electronics",
    title: "Black earbuds",
    description: "Left them in the library",
    color: "black",
    brand: "JBL",
    model: "Tune 510BT",
    uniqueFeatures: "engraved initials",
    condition: "like new",
    size: "medium",
    location: "Main Library",
    time: "2024-01-01T10:00:00.000Z",
    image: "https://example.test/photo.jpg",
  });
});

test("missing optional item fields become null, required ones stay", () => {
  const vector = extractFeatureVector({
    item: { category: "keys", title: "Car keys", description: "Honda fob" },
    location: "Cafeteria",
    dateTime: "2024-01-01T10:00:00.000Z",
  });

  assert.equal(vector.category, "keys");
  assert.equal(vector.title, "Car keys");
  assert.equal(vector.description, "Honda fob");
  assert.equal(vector.location, "Cafeteria");
  assert.equal(vector.time, "2024-01-01T10:00:00.000Z");
  assert.equal(vector.color, null);
  assert.equal(vector.brand, null);
  assert.equal(vector.model, null);
  assert.equal(vector.uniqueFeatures, null);
  assert.equal(vector.condition, null);
  assert.equal(vector.size, null);
  assert.equal(vector.image, null);
});

test("empty-string values become null", () => {
  const vector = extractFeatureVector({
    item: {
      category: "",
      title: "",
      description: "",
      color: "",
      brand: "",
      model: "",
      uniqueFeatures: "",
      condition: "",
      size: "",
      imageUrl: "",
    },
    location: "",
    dateTime: "",
  });

  assert.deepEqual(vector, {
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
  });
});

test("undefined item yields all-null item keys but keeps location and time", () => {
  const vector = extractFeatureVector({
    location: "Gymnasium",
    dateTime: "2024-02-02T08:00:00.000Z",
  });

  assert.deepEqual(vector, {
    category: null,
    title: null,
    description: null,
    color: null,
    brand: null,
    model: null,
    uniqueFeatures: null,
    condition: null,
    size: null,
    location: "Gymnasium",
    time: "2024-02-02T08:00:00.000Z",
    image: null,
  });
});

test("an unpopulated ObjectId-like item degrades to nulls without throwing", () => {
  const objectIdLike = {
    _bsontype: "ObjectID",
    id: { type: "Buffer", data: [] },
  };

  const vector = extractFeatureVector({
    item: objectIdLike,
    location: "Hostel",
    dateTime: "2024-03-03T12:00:00.000Z",
  });

  assert.equal(vector.category, null);
  assert.equal(vector.title, null);
  assert.equal(vector.description, null);
  assert.equal(vector.image, null);
  assert.equal(vector.location, "Hostel");
  assert.equal(vector.time, "2024-03-03T12:00:00.000Z");
});
