import { test } from "node:test";
import assert from "node:assert/strict";
import { rankMatches, type RankableReport } from "../src/matching/ranking";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

const candidate = (id: string, overrides: Partial<RankableReport> = {}): RankableReport => ({
  _id: id,
  type: "found",
  poster: `owner${id}`,
  title: "black earbuds",
  category: "electronics",
  location: "Main Library",
  dateLostOrFound: "2024-01-01T00:00:00.000Z",
  ...overrides,
});

test("sorts by score descending and honours the limit", async () => {
  const strong = candidate("F1");
  const weak = candidate("F2", { title: "unrelated umbrella", location: "Cafeteria" });

  const matches = await rankMatches(source(), [weak, strong], { limit: 1 });

  assert.equal(matches.length, 1);
  assert.equal(matches[0].foundReportId, "F1");
  assert.equal(matches[0].lostReportId, "L1");
  assert.equal(matches[0].lostReportOwnerId, "ownerL");
  assert.equal(matches[0].report._id, "F1");
});

test("a found source swaps the lost and found ids", async () => {
  const src = source({ _id: "F9", type: "found", poster: "ownerF" });
  const cand = candidate("L9", { type: "lost", poster: "ownerLost" });

  const [match] = await rankMatches(src, [cand]);

  assert.equal(match.lostReportId, "L9");
  assert.equal(match.foundReportId, "F9");
  assert.equal(match.lostReportOwnerId, "ownerLost");
});

test("runs at most two image calls concurrently", async () => {
  let active = 0;
  let maxActive = 0;
  let calls = 0;
  const provider = async () => {
    calls += 1;
    active += 1;
    maxActive = Math.max(maxActive, active);
    await delay(10);
    active -= 1;
    return 0.5;
  };

  const candidates = ["F1", "F2", "F3", "F4", "F5", "F6"].map((id) => candidate(id));
  await rankMatches(source(), candidates, { imageSimilarity: provider });

  assert.equal(calls, 6);
  assert.ok(maxActive <= 2, `expected max 2 concurrent calls, saw ${maxActive}`);
});

test("memoises the provider promise per lost:found pair", async () => {
  let calls = 0;
  const provider = async () => {
    calls += 1;
    return 0.5;
  };

  const dup = candidate("F1");
  await rankMatches(source(), [dup, { ...dup }], { imageSimilarity: provider });

  assert.equal(calls, 1);
});

test("provider failures resolve to a null image similarity", async () => {
  const syncThrow = await rankMatches(source(), [candidate("F1")], {
    imageSimilarity: () => {
      throw new Error("boom");
    },
  });
  assert.equal(syncThrow[0].imageSimilarity, null);
  assert.equal(syncThrow[0].evidence.image.status, "missing");

  const asyncReject = await rankMatches(source(), [candidate("F2")], {
    imageSimilarity: async () => {
      throw new Error("boom");
    },
  });
  assert.equal(asyncReject[0].imageSimilarity, null);
});

test("an expired budget starts no new calls but still scores", async () => {
  process.env.LOSTFOUND_ML_MATCHING_DEADLINE_MS = "10";
  try {
    let calls = 0;
    const provider = async () => {
      calls += 1;
      await delay(200);
      return 0.99;
    };

    const [match] = await rankMatches(source(), [candidate("F1")], {
      imageSimilarity: provider,
    });

    assert.equal(calls, 1);
    assert.equal(match.imageSimilarity, null);
    assert.equal(match.evidence.image.status, "missing");
    assert.equal(match.score, 1);
    assert.equal(match.confidence, "high");
  } finally {
    delete process.env.LOSTFOUND_ML_MATCHING_DEADLINE_MS;
  }
});

test("a resolved image similarity is folded into the score", async () => {
  const src = source({ imageUrl: "http://x/lost.jpg" });
  const cand = candidate("F1", {
    category: "keys",
    title: "keys",
    location: "Cafeteria",
    imageUrl: "http://x/found.jpg",
  });

  const withoutImage = await rankMatches(src, [cand]);
  const withImage = await rankMatches(src, [cand], {
    imageSimilarity: async () => 0.95,
  });

  assert.equal(withImage[0].imageSimilarity, 0.95);
  assert.ok(withImage[0].score > withoutImage[0].score);
});
