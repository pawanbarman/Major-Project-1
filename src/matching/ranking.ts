import { extractFeatureVector, type FeatureVector } from "./featureExtractor";
import { toMatchReport, type MatchReportInput } from "./adapters";
import {
  compareFeatureVectors,
  type Confidence,
  type FieldEvidence,
} from "./ruleBasedMatcher";

export interface RankableReport extends MatchReportInput {
  _id: unknown;
  type: string;
  poster?: unknown;
  privateDetails?: string | null;
}

export type ImageSimilarityProvider = (
  lost: FeatureVector,
  found: FeatureVector,
) => number | null | Promise<number | null>;

export interface RankOptions {
  limit?: number;
  imageSimilarity?: ImageSimilarityProvider | null;
}

export interface RankedMatch<T extends RankableReport = RankableReport> {
  lostReportId: string;
  foundReportId: string;
  lostReportOwnerId: string | null;
  score: number;
  confidence: Confidence;
  evidence: Record<string, FieldEvidence>;
  summary: string[];
  imageSimilarity: number | null;
  report: T;
}

const WORKERS = 2;
const DEFAULT_DEADLINE_MS = 5000;

function deadlineMs(): number {
  const value = Number(process.env.LOSTFOUND_ML_MATCHING_DEADLINE_MS);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_DEADLINE_MS;
}

export function ownerId(poster: unknown): string | null {
  if (poster == null) return null;
  if (typeof poster === "object" && "_id" in poster) {
    return String((poster as { _id: unknown })._id);
  }
  return String(poster);
}

function raceBudget(
  promise: Promise<number | null> | number | null,
  deadline: number,
): Promise<number | null> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), remaining);
    Promise.resolve(promise)
      .then(
        (value) => resolve(typeof value === "number" ? value : null),
        () => resolve(null),
      )
      .finally(() => clearTimeout(timer));
  });
}

export async function rankMatches<T extends RankableReport>(
  report: T,
  candidates: T[],
  options: RankOptions = {},
): Promise<RankedMatch<T>[]> {
  const limit = options.limit ?? 10;
  const provider = options.imageSimilarity ?? null;
  const deadline = Date.now() + deadlineMs();
  const sourceIsLost = report.type === "lost";
  const memo = new Map<string, Promise<number | null>>();
  const results: { index: number; match: RankedMatch<T> }[] = [];

  let cursor = 0;
  const worker = async (): Promise<void> => {
    for (;;) {
      const index = cursor++;
      if (index >= candidates.length) return;
      const candidate = candidates[index];

      const lostReport = sourceIsLost ? report : candidate;
      const foundReport = sourceIsLost ? candidate : report;
      const lostVector = extractFeatureVector(toMatchReport(lostReport));
      const foundVector = extractFeatureVector(toMatchReport(foundReport));

      const lostReportId = String(lostReport._id);
      const foundReportId = String(foundReport._id);

      const imageSimilarity = await obtainImageSimilarity(
        lostReportId,
        foundReportId,
        lostVector,
        foundVector,
      );

      const result = compareFeatureVectors(lostVector, foundVector, {
        imageSimilarity,
      });

      results.push({
        index,
        match: {
          lostReportId,
          foundReportId,
          lostReportOwnerId: ownerId(lostReport.poster),
          score: result.score,
          confidence: result.confidence,
          evidence: result.evidence,
          summary: result.summary,
          imageSimilarity,
          report: candidate,
        },
      });
    }
  };

  function obtainImageSimilarity(
    lostReportId: string,
    foundReportId: string,
    lostVector: FeatureVector,
    foundVector: FeatureVector,
  ): Promise<number | null> {
    if (!provider) return Promise.resolve(null);
    if (Date.now() >= deadline) return Promise.resolve(null);

    const key = `${lostReportId}:${foundReportId}`;
    const existing = memo.get(key);
    if (existing) return existing;

    const call = (async () => {
      try {
        return await raceBudget(
          provider(lostVector, foundVector),
          deadline,
        );
      } catch {
        return null;
      }
    })();
    memo.set(key, call);
    return call;
  }

  const workers = Array.from({ length: WORKERS }, () => worker());
  await Promise.all(workers);

  results.sort((a, b) => b.match.score - a.match.score || a.index - b.index);
  return results.slice(0, limit).map((entry) => entry.match);
}
