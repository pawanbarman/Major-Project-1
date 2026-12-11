// Client for the ML match service. Server-only by use: called from server
// actions and route handlers, never from the browser.
//
// Every helper degrades to null on any failure. Match scoring is a
// progressive enhancement: the ML service is tried first, and when it is
// unconfigured or down the deterministic rule engine in ../matching scores
// instead. Anything that still cannot be scored renders without badges.
// Deletion over cleverness: the caller checks for null and moves on.

import { scoreWithEngine } from "../matching/fallback";

const ML_SERVICE_URL = (process.env.ML_SERVICE_URL ?? "").replace(/\/+$/, "");
const ML_SERVICE_TIMEOUT_MS = Number(
  process.env.ML_SERVICE_TIMEOUT_MS ?? 15_000,
);

// Matching is always on: when the ML service is configured it takes priority,
// and when it is missing or down the TypeScript rule engine answers instead
// (see scoreFeed). Callers gate their work on this single flag.
export const MATCHING_ENABLED = true;

// Match percentage (final_score * 100) at or above which a card is flagged
// as a possible match. Tune per campus; below it the card renders untouched.
export const MATCH_PCT_THRESHOLD = Number(process.env.MATCH_PCT_THRESHOLD ?? 40);

// Cost caps: matching runs at browse time, once per reference post, so bound
// both axes. A viewer rarely has more than a couple of open posts.
const MAX_REFERENCE_POSTS = 5;
const MAX_CANDIDATES = 100;

type ServiceResult<T> = T | null;

async function postJson<T>(
  path: string,
  body: unknown,
): Promise<ServiceResult<T>> {
  const res = await fetch(`${ML_SERVICE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ML_SERVICE_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

export type EmbedImageResult = ServiceResult<{ embedding: number[] }>;

// 768-d L2-normalized embedding of one compressed image, or null.
export async function embedImage(image: Buffer): Promise<number[] | null> {
  if (!ML_SERVICE_URL) return null;
  try {
    const result = await postJson<{ embedding: number[] }>("/embed", {
      image_b64: image.toString("base64"),
    });
    return result?.embedding ?? null;
  } catch {
    return null;
  }
}

export type MatchCandidate = {
  id: string;
  type: string;
  title: string;
  description: string;
  // effective labels: "other" categories/locations are resolved first
  category: string;
  location: string;
  date: string | null;
  embedding?: number[] | null;
};

type ScoreResponse = { results: { id: string; final_score: number }[] };

// Scores feed candidates against the viewer's own posts, pairing lost with
// found and vice versa. Each candidate keeps the best score across all
// matching references. The ML service is tried first; if it is unconfigured or
// any call fails, the deterministic rule engine scores instead, so badges
// survive an ML outage. Returns an empty Map when there is nothing to match.
export async function scoreFeed(
  references: MatchCandidate[],
  candidates: MatchCandidate[],
): Promise<Map<string, number>> {
  if (!references.length || !candidates.length) return new Map();

  if (ML_SERVICE_URL) {
    const ml = await scoreWithMl(references, candidates);
    if (ml) return ml;
  }
  return scoreWithEngine(references, candidates);
}

// The ML path. Returns null on any failure (unavailable service, bad response)
// so scoreFeed can fall back to the rule engine.
async function scoreWithMl(
  references: MatchCandidate[],
  candidates: MatchCandidate[],
): Promise<Map<string, number> | null> {
  const lostRefs = references.filter((r) => r.type === "lost");
  const foundRefs = references.filter((r) => r.type === "found");
  const foundCandidates = candidates.filter((c) => c.type === "found");
  const lostCandidates = candidates.filter((c) => c.type === "lost");

  const best = new Map<string, number>();
  const groups: [MatchCandidate[], MatchCandidate[]][] = [
    [lostRefs, foundCandidates],
    [foundRefs, lostCandidates],
  ];

  try {
    for (const [refs, cands] of groups) {
      if (!refs.length || !cands.length) continue;
      const candidateSlice = cands.slice(0, MAX_CANDIDATES);
      for (const reference of refs.slice(0, MAX_REFERENCE_POSTS)) {
        const result = await postJson<ScoreResponse>("/score", {
          query: reference,
          candidates: candidateSlice,
        });
        if (!result) return null;
        for (const entry of result.results) {
          const previous = best.get(entry.id);
          if (previous === undefined || entry.final_score > previous) {
            best.set(entry.id, entry.final_score);
          }
        }
      }
    }
  } catch {
    return null;
  }
  return best;
}