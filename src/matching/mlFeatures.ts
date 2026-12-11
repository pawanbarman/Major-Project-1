// TypeScript mirror of ml-service/services/features.py. Kept value-for-value
// identical so the fallback and the ML service describe pairs the same way.
// Parity is pinned by test/mlFeatures.test.ts; change both files together.
//
// Naming: the ML service uses `unique_feature` (singular) for the field the
// rule engine calls `uniqueFeatures`.

import { tokenize } from "./similarity";

export const COLORS = [
  "black", "white", "red", "blue", "dark blue", "navy", "green", "yellow",
  "orange", "purple", "pink", "brown", "gray", "grey", "silver", "gold",
  "teal", "beige", "maroon", "olive", "cyan", "magenta", "tan",
];

export const BRANDS = [
  "apple", "samsung", "sony", "bose", "jbl", "nike", "adidas", "puma",
  "dell", "hp", "lenovo", "asus", "acer", "oneplus", "xiaomi", "realme",
  "oppo", "vivo", "motorola", "google", "microsoft", "anker", "skullcandy",
  "boat", "canon", "nikon", "casio", "fossil", "ray-ban", "gucci", "levi's",
];

export const CONDITIONS = [
  "brand new", "like new", "good condition", "fair condition", "slightly used",
  "used", "mint", "refurbished", "scratched", "damaged", "broken", "cracked",
  "dirty", "water damaged", "worn", "sealed", "new",
];

export const UNIQUE_WORDS = [
  "engraved", "monogram", "embroidered", "personalized", "personalised",
  "custom", "handmade", "hand made", "etched", "sticker", "stickers",
  "decal", "decals", "initials", "logo", "autograph", "autographed",
  "stitched", "limited edition",
];

export const TITLE_STOP = new Set([
  "lost", "found", "missing", "my", "our", "your", "his", "her", "their",
  "the", "a", "an", "of", "in", "on", "at", "and", "or", "with", "for",
  "to", "is", "was", "it", "this", "that", "some", "near", "by",
]);

const SIZE_UNIT_RE =
  /\b\d+(?:\.\d+)?\s*(?:inches?|inch|gb|tb|mb|kg|g|ml|cl|l)\b/;
const SIZE_WORD_RE = /\b(?:small|medium|large|x-small|x-large|xxl|xl|xs)\b/;
const MODEL_RE = /\b(?=[a-z0-9]*[a-z])(?=[a-z0-9]*\d)[a-z0-9]{2,}\b/g;

export interface Attributes {
  color: string | null;
  brand: string | null;
  model: string | null;
  unique_feature: string | null;
  condition: string | null;
  size: string | null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findWords(text: string, values: string[]): string | null {
  const pattern = new RegExp(
    "\\b(?:" + values.map(escapeRegExp).join("|") + ")\\b",
  );
  const match = pattern.exec(text);
  return match ? match[0] : null;
}

function findModel(text: string): string | null {
  MODEL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = MODEL_RE.exec(text)) !== null) {
    if (match[0].length >= 3) return match[0];
  }
  return null;
}

function findSize(text: string): string | null {
  const unit = SIZE_UNIT_RE.exec(text);
  if (unit) return unit[0];
  const word = SIZE_WORD_RE.exec(text);
  return word ? word[0] : null;
}

export function extractAttributes(
  title: string,
  description: string,
): Attributes {
  const text = `${title} ${description}`.toLowerCase();
  return {
    color: findWords(text, COLORS),
    brand: findWords(text, BRANDS),
    model: findModel(text),
    unique_feature: findWords(text, UNIQUE_WORDS),
    condition: findWords(text, CONDITIONS),
    size: findSize(text),
  };
}

function tokenSet(text: string | null | undefined): Set<string> {
  return new Set(tokenize(text ?? ""));
}

export function jaccard(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  const left = tokenSet(a);
  const right = tokenSet(b);
  if (left.size === 0 || right.size === 0) return 0;
  let intersection = 0;
  for (const token of left) {
    if (right.has(token)) intersection += 1;
  }
  return intersection / (left.size + right.size - intersection);
}

export function overlap(
  a: string | null | undefined,
  b: string | null | undefined,
  skip?: Set<string>,
): number {
  let left = tokenSet(a);
  let right = tokenSet(b);
  if (skip) {
    left = new Set([...left].filter((token) => !skip.has(token)));
    right = new Set([...right].filter((token) => !skip.has(token)));
  }
  if (left.size === 0 || right.size === 0) return 0;
  let intersection = 0;
  for (const token of left) {
    if (right.has(token)) intersection += 1;
  }
  return intersection / Math.min(left.size, right.size);
}

export function attrSim(
  a: string | null,
  b: string | null,
): number {
  if (!a || !b) return 0.5;
  return a === b || a.includes(b) || b.includes(a) ? 1 : 0;
}

export function enumSim(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  if (!a && !b) return 0.5;
  return (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase()
    ? 1
    : 0;
}

export function locationSim(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  if (!a || !b) return 0.5;
  return overlap(a, b);
}

function dayNumber(value: string): number | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.floor(date.getTime() / 86_400_000);
}

export function timeSim(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  if (!a || !b) return 0.5;
  const left = dayNumber(a);
  const right = dayNumber(b);
  if (left === null || right === null) return 0.5;
  return 1 / (1 + Math.abs(right - left) / 14);
}

export const ML_FEATURE_ORDER = [
  "category_similarity",
  "title_similarity",
  "description_similarity",
  "color_similarity",
  "brand_similarity",
  "model_similarity",
  "unique_feature_similarity",
  "condition_similarity",
  "size_similarity",
  "location_similarity",
  "time_similarity",
] as const;

export type MlFeatureName = (typeof ML_FEATURE_ORDER)[number];

export interface MatchPairInput {
  title?: string | null;
  description?: string | null;
  category?: string | null;
  location?: string | null;
  date?: string | null;
}

export function buildPairFeatures(
  query: MatchPairInput,
  candidate: MatchPairInput,
): Record<MlFeatureName, number> {
  const q = extractAttributes(query.title ?? "", query.description ?? "");
  const c = extractAttributes(candidate.title ?? "", candidate.description ?? "");

  return {
    category_similarity: enumSim(query.category, candidate.category),
    title_similarity: overlap(query.title, candidate.title, TITLE_STOP),
    description_similarity: jaccard(query.description, candidate.description),
    color_similarity: attrSim(q.color, c.color),
    brand_similarity: attrSim(q.brand, c.brand),
    model_similarity: attrSim(q.model, c.model),
    unique_feature_similarity: attrSim(q.unique_feature, c.unique_feature),
    condition_similarity: attrSim(q.condition, c.condition),
    size_similarity: attrSim(q.size, c.size),
    location_similarity: locationSim(query.location, candidate.location),
    time_similarity: timeSim(query.date, candidate.date),
  };
}
