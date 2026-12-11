import {
  calculateDateSimilarity,
  calculateFieldSimilarity,
  calculateLocationSimilarity,
  calculateTextSimilarity,
  hasValue,
} from "./similarity";
import {
  FEATURE_FIELDS,
  type FeatureField,
  type FeatureVector,
} from "./featureExtractor";

export const CONFIDENCE_THRESHOLDS = { high: 0.7, medium: 0.4 };
export const CONTRADICTION_FACTOR = 0.5;
export const STRONG_MATCH = 0.9;
export const PARTIAL_MATCH = 0.4;
export const MIN_EVIDENCE_WEIGHT = 0.1;

export type Confidence = "high" | "medium" | "low";

export interface FieldEvidence {
  status: "match" | "partial" | "different" | "contradictory" | "missing";
  similarity: number | null;
  matching: string[];
  missing: string[];
  contradictory: string[];
}

export interface MatchResult {
  score: number;
  confidence: Confidence;
  evidence: Record<string, FieldEvidence>;
  summary: string[];
}

export function scoreToConfidence(score: number): Confidence {
  if (score >= CONFIDENCE_THRESHOLDS.high) return "high";
  if (score >= CONFIDENCE_THRESHOLDS.medium) return "medium";
  return "low";
}

const SIMILARITY_FNS: Record<
  string,
  (a: unknown, b: unknown) => number | null
> = {
  category: calculateFieldSimilarity,
  color: calculateFieldSimilarity,
  brand: calculateFieldSimilarity,
  model: calculateFieldSimilarity,
  condition: calculateFieldSimilarity,
  size: calculateFieldSimilarity,
  title: calculateTextSimilarity,
  description: calculateTextSimilarity,
  uniqueFeatures: calculateTextSimilarity,
  location: calculateLocationSimilarity,
  time: calculateDateSimilarity,
};

function missingEvidence(label?: string): FieldEvidence {
  return {
    status: "missing",
    similarity: null,
    matching: [],
    missing: label ? [label] : [],
    contradictory: [],
  };
}

function splitUnique(value: string): string[] {
  const parts = value
    .split(/[,;]+/)
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  return parts.length ? parts : [value.trim().toLowerCase()];
}

export function compareField(
  field: FeatureField,
  a: string | null,
  b: string | null,
): FieldEvidence {
  const hasA = hasValue(a);
  const hasB = hasValue(b);
  if (!hasA && !hasB) return missingEvidence();
  if (hasA !== hasB) return missingEvidence(field.label);

  const similarity = SIMILARITY_FNS[field.key](a, b) ?? 0;

  if (field.key === "uniqueFeatures") {
    const left = splitUnique(a as string);
    const right = splitUnique(b as string);
    const matching = left.filter((token) => right.includes(token));
    const missing = left.filter((token) => !right.includes(token));
    const status =
      similarity >= STRONG_MATCH
        ? "match"
        : similarity >= PARTIAL_MATCH
          ? "partial"
          : "different";
    return { status, similarity, matching, missing, contradictory: [] };
  }

  if (field.type === "strict") {
    if (similarity === 1) {
      return {
        status: "match",
        similarity,
        matching: [String(a)],
        missing: [],
        contradictory: [],
      };
    }
    if (similarity > 0) {
      return {
        status: "partial",
        similarity,
        matching: [],
        missing: [],
        contradictory: [],
      };
    }
    return {
      status: "contradictory",
      similarity,
      matching: [],
      missing: [],
      contradictory: [String(b)],
    };
  }

  const status =
    similarity >= STRONG_MATCH
      ? "match"
      : similarity >= PARTIAL_MATCH
        ? "partial"
        : "different";
  return { status, similarity, matching: [], missing: [], contradictory: [] };
}

export function compareImageField(
  valueA: string | null,
  similarity: number | null | undefined,
): FieldEvidence {
  if (typeof similarity === "number" && similarity >= 0 && similarity <= 1) {
    const status =
      similarity >= STRONG_MATCH
        ? "match"
        : similarity >= PARTIAL_MATCH
          ? "partial"
          : "different";
    return {
      status,
      similarity,
      matching: status === "match" ? [valueA || ""] : [],
      missing: [],
      contradictory: [],
    };
  }
  return missingEvidence();
}

export function buildSummary(
  evidence: Record<string, FieldEvidence>,
  lost: FeatureVector,
  found: FeatureVector,
): string[] {
  const summary: string[] = [];
  const missingLabels = new Set<string>();

  for (const field of FEATURE_FIELDS) {
    const item = evidence[field.key];
    if (!item) continue;

    if (item.status === "missing") {
      if (item.missing.length > 0 && !missingLabels.has(field.label)) {
        missingLabels.add(field.label);
        summary.push(field.label);
      }
      continue;
    }

    if (item.status === "contradictory") {
      const lostValue = lost[field.key as keyof FeatureVector] ?? "unknown";
      const foundValue = found[field.key as keyof FeatureVector] ?? "unknown";
      summary.push(`${field.label}: ${lostValue} vs ${foundValue}`);
      continue;
    }

    if (item.status === "partial") {
      summary.push(`Partially similar ${field.label}`);
      continue;
    }

    if (item.status === "match") {
      summary.push(
        field.type === "strict"
          ? `Same ${field.label}`
          : `Similar ${field.label}`,
      );
    }
  }

  return summary;
}

function clamp(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export function compareFeatureVectors(
  lost: FeatureVector,
  found: FeatureVector,
  options: { imageSimilarity?: number | null } = {},
): MatchResult {
  let numerator = 0;
  let denominator = 0;
  const evidence: Record<string, FieldEvidence> = {};

  for (const field of FEATURE_FIELDS) {
    const a = lost[field.key as keyof FeatureVector];
    const b = found[field.key as keyof FeatureVector];

    if (field.type === "image") {
      const item = compareImageField(a, options.imageSimilarity);
      if (item.status !== "missing") {
        numerator += (item.similarity ?? 0) * field.weight;
        denominator += field.weight;
      }
      evidence[field.key] = item;
      continue;
    }

    const item = compareField(field, a, b);
    evidence[field.key] = item;
    if (item.status === "missing") continue;

    let contribution = item.similarity ?? 0;
    if (field.type === "strict" && item.status === "contradictory") {
      contribution = -CONTRADICTION_FACTOR;
    }
    numerator += contribution * field.weight;
    denominator += field.weight;
  }

  const rawScore = denominator === 0 ? 0 : clamp(numerator / denominator);
  const coverage =
    denominator >= MIN_EVIDENCE_WEIGHT
      ? 1
      : denominator / MIN_EVIDENCE_WEIGHT;
  const score = Number((rawScore * coverage).toFixed(4));

  return {
    score,
    confidence: scoreToConfidence(score),
    evidence,
    summary: buildSummary(evidence, lost, found),
  };
}
