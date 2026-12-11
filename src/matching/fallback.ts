import { toMatchReport, type MatchReportInput } from "./adapters";
import { extractFeatureVector, type FeatureVector } from "./featureExtractor";
import { compareFeatureVectors } from "./ruleBasedMatcher";

export interface EngineScoreInput extends MatchReportInput {
  id: string;
  type: string;
}

// Rule-engine fallback for a feed: scores every opposite-type reference against
// every candidate and keeps each candidate's best score. Same shape as the ML
// path (candidate id -> 0..1) so callers cannot tell which engine answered.
export function scoreWithEngine(
  references: EngineScoreInput[],
  candidates: EngineScoreInput[],
): Map<string, number> {
  const best = new Map<string, number>();
  if (!references.length || !candidates.length) return best;

  const referenceVectors = references.map((reference) => ({
    type: reference.type,
    vector: extractFeatureVector(toMatchReport(reference)),
  }));
  const candidateVectors = new Map<string, { type: string; vector: FeatureVector }>(
    candidates.map((candidate) => [
      candidate.id,
      {
        type: candidate.type,
        vector: extractFeatureVector(toMatchReport(candidate)),
      },
    ]),
  );

  for (const reference of referenceVectors) {
    for (const [id, candidate] of candidateVectors) {
      if (reference.type === candidate.type) continue;
      const { score } = compareFeatureVectors(
        reference.vector,
        candidate.vector,
        {},
      );
      const previous = best.get(id);
      if (previous === undefined || score > previous) best.set(id, score);
    }
  }

  return best;
}
