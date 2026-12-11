import { test } from "node:test";
import assert from "node:assert/strict";
import {
  findMatches,
  getMatchesForUser,
  stripPrivateDetails,
  type MatchPairSource,
  type MatchRepository,
} from "../src/matching/matchingService";
import type { RankableReport } from "../src/matching/ranking";

const source = (overrides: Partial<RankableReport> = {}): RankableReport => ({
  _id: "L1",
  type: "lost",
  poster: "ownerL",
  title: "black earbuds",
  category: "electronics",
  location: "Main Library",
  dateLostOrFound: "2024-01-01T00:00:00.000Z",
  ...overrides,
});

const candidate = (
  id: string,
  overrides: Partial<RankableReport> = {},
): RankableReport => ({
  _id: id,
  type: "found",
  poster: `owner${id}`,
  title: "black earbuds",
  category: "electronics",
  location: "Main Library",
  dateLostOrFound: "2024-01-01T00:00:00.000Z",
  ...overrides,
});

function memoryRepo(existing: string[] = []) {
  const saved: { lostReportId: string; foundReportId: string; score: number }[] =
    [];
  const repo: MatchRepository = {
    async exists(lostReportId, foundReportId) {
      return existing.includes(`${lostReportId}:${foundReportId}`);
    },
    async save(match) {
      saved.push(match);
    },
  };
  return { repo, saved };
}

test("a low-scoring pair is ranked but not persisted", async () => {
  const weak = candidate("F1", {
    category: "keys",
    title: "unrelated umbrella",
    location: "Cafeteria",
    dateLostOrFound: "2024-06-01T00:00:00.000Z",
  });
  const { repo, saved } = memoryRepo();

  const matches = await findMatches(source(), [weak], repo);

  assert.equal(matches.length, 1);
  assert.ok(matches[0].score < 0.6);
  assert.equal(saved.length, 0);
});

test("a confident pair is persisted with a rounded percentage", async () => {
  const { repo, saved } = memoryRepo();

  await findMatches(source(), [candidate("F1")], repo);

  assert.deepEqual(saved, [
    { lostReportId: "L1", foundReportId: "F1", score: 100 },
  ]);
});

test("an existing pair is not saved again", async () => {
  const { repo, saved } = memoryRepo(["L1:F1"]);

  await findMatches(source(), [candidate("F1")], repo);

  assert.equal(saved.length, 0);
});

test("the read path recomputes evidence with no image", async () => {
  const pairSource: MatchPairSource = {
    async list() {
      return [
        {
          lost: source({ photoUrl: "/api/photo/aaa" }),
          found: candidate("F1", { photoUrl: "/api/photo/bbb" }),
        },
      ];
    },
  };

  const [match] = await getMatchesForUser("ownerL", pairSource);

  assert.equal(match.imageSimilarity, null);
  assert.equal(match.evidence.image.status, "missing");
  assert.equal(match.score, 1);
  assert.equal(match.lostReportOwnerId, "ownerL");
});

test("the read path strips privateDetails", async () => {
  const pairSource: MatchPairSource = {
    async list() {
      return [
        {
          lost: source(),
          found: candidate("F1", { privateDetails: "serial 12345" }),
        },
      ];
    },
  };

  const [match] = await getMatchesForUser("ownerL", pairSource);

  assert.equal("privateDetails" in match.report, false);
  assert.equal(
    "privateDetails" in stripPrivateDetails({ privateDetails: "x", a: 1 }),
    false,
  );
});
