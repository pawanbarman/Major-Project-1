import { toMatchReport } from "./adapters";
import { extractFeatureVector } from "./featureExtractor";
import {
  ownerId,
  rankMatches,
  type RankOptions,
  type RankableReport,
  type RankedMatch,
} from "./ranking";
import { compareFeatureVectors } from "./ruleBasedMatcher";

// Below this score a pair is left out of persistence entirely: weaker
// suggestions stay transient, only confident matches are written.
export const PERSISTENCE_THRESHOLD = 0.6;

export interface MatchRepository {
  exists(lostReportId: string, foundReportId: string): Promise<boolean>;
  save(match: {
    lostReportId: string;
    foundReportId: string;
    score: number;
  }): Promise<void>;
}

export interface MatchPair {
  lost: RankableReport;
  found: RankableReport;
}

export interface MatchPairSource {
  list(userId: string): Promise<MatchPair[]>;
}

// Ranks a report against its candidates, then persists every pairing at or
// above the threshold that is not already stored. Scoring runs no matter what;
// persistence is best-effort and idempotent. Returns the full ranked list.
export async function findMatches(
  report: RankableReport,
  candidates: RankableReport[],
  repository: MatchRepository,
  options: RankOptions = {},
): Promise<RankedMatch[]> {
  const matches = await rankMatches(report, candidates, options);
  for (const match of matches) {
    if (match.score < PERSISTENCE_THRESHOLD) continue;
    if (await repository.exists(match.lostReportId, match.foundReportId)) {
      continue;
    }
    await repository.save({
      lostReportId: match.lostReportId,
      foundReportId: match.foundReportId,
      score: Math.round(match.score * 100),
    });
  }
  return matches;
}

export function stripPrivateDetails<T extends object>(report: T): T {
  const clone = { ...report } as T & { privateDetails?: unknown };
  delete clone.privateDetails;
  return clone as T;
}

// Read path for a user's saved matches. Evidence is recomputed from the live
// posts (image excluded), so a match never returns stale, stored field
// breakdowns, and the other party's private details are dropped.
export async function getMatchesForUser(
  userId: string,
  source: MatchPairSource,
): Promise<RankedMatch[]> {
  const pairs = await source.list(userId);
  return pairs.map(({ lost, found }) => {
    const result = compareFeatureVectors(
      extractFeatureVector(toMatchReport(lost)),
      extractFeatureVector(toMatchReport(found)),
      {},
    );
    return {
      lostReportId: String(lost._id),
      foundReportId: String(found._id),
      lostReportOwnerId: ownerId(lost.poster),
      score: result.score,
      confidence: result.confidence,
      evidence: result.evidence,
      summary: result.summary,
      imageSimilarity: null,
      report: stripPrivateDetails(found),
    } satisfies RankedMatch;
  });
}
