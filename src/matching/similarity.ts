export function normalize(value: unknown): string {
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, " ");
}

export function tokenize(value: unknown): string[] {
  return normalize(value).split(/\s+/).filter(Boolean);
}

export function hasValue(value: unknown): boolean {
  return value != null && String(value).trim().length > 0;
}

export function calculateTextSimilarity(a: unknown, b: unknown): number | null {
  if (!hasValue(a) || !hasValue(b)) return null;

  const setA = new Set(tokenize(a));
  const setB = new Set(tokenize(b));
  if (setA.size === 0 || setB.size === 0) return null;

  if (normalize(a) === normalize(b)) return 1;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? null : intersection / union;
}

export const calculateFieldSimilarity = calculateTextSimilarity;

export const calculateLocationSimilarity = calculateTextSimilarity;

export function calculateDateSimilarity(a: unknown, b: unknown): number | null {
  if (a == null || b == null) return null;

  const left = new Date(a as string | number | Date);
  const right = new Date(b as string | number | Date);
  if (Number.isNaN(left.getTime()) || Number.isNaN(right.getTime())) return null;

  const hours = Math.abs(left.getTime() - right.getTime()) / 3_600_000;
  if (hours <= 1) return 1;
  if (hours <= 6) return 0.8;
  if (hours <= 12) return 0.6;
  if (hours <= 24) return 0.4;
  if (hours <= 48) return 0.2;
  return 0;
}
