// Phase 15: runnable verification for the ML match feature, alongside the
// other check:* scripts. It talks to the service over HTTP only, so it needs
// no database and no running Next server.
//
//   ML_SERVICE_URL unset  -> skips, exit 0 (matching is off, nothing to check)
//   service unreachable   -> the checks fail, exit 1
//
// The earbud pair is the real seed pair from the Phase 12 calibration; the
// notebook is the unrelated control. A revert of the services/features.py fix
// drops the pair back under 40% and this script goes red, so it pins that fix.

const base = (process.env.ML_SERVICE_URL ?? "").replace(/\/+$/, "");

if (!base) {
  console.log("ML_SERVICE_URL is not set; skipping the match checks.");
  process.exit(0);
}

const TIMEOUT_MS = Number(process.env.ML_SERVICE_TIMEOUT_MS ?? 15_000);
// The separation bar the Phase 12 calibration settled on, not the display
// threshold: the pair must clear it, the unrelated item must stay under it.
const SEPARATION_PCT = 40;

const checks = [];
function check(name, fn) {
  checks.push([name, fn]);
}

async function post(path, body) {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Connection: "close" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`POST ${path} returned ${res.status}`);
  return res.json();
}

// Raw fields, exactly as src/lib/postCards.ts sends them: effective labels,
// an ISO date, and a stored embedding (none here, so metadata-only scoring).
const lostEarbuds = {
  id: "lost-earbuds",
  type: "lost",
  title: "Firebolt ear buds",
  description: "",
  category: "electronics",
  location: "in a train seat",
  date: "2026-10-01",
  embedding: null,
};
const foundEarbuds = {
  id: "found-earbuds",
  type: "found",
  title: "Golden ear buds",
  description: "",
  category: "electronics",
  location: "train upper seat",
  date: "2026-10-02",
  embedding: null,
};
const unrelated = {
  id: "red-notebook",
  type: "found",
  title: "Red ruled notebook",
  description: "",
  category: "notebooks",
  location: "Cafeteria",
  date: "2026-01-05",
  embedding: null,
};

check("health answers", async () => {
  const res = await fetch(`${base}/health`, {
    headers: { Connection: "close" },
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) throw new Error(`GET /health returned ${res.status}`);
  const body = await res.json();
  if (body.status !== "ok") throw new Error(`status was ${body.status}`);
});

check("/score returns the expected shape", async () => {
  const body = await post("/score", {
    query: lostEarbuds,
    candidates: [foundEarbuds],
  });
  if (!Array.isArray(body.results)) throw new Error("results was not an array");
  if (body.results.length !== 1) {
    throw new Error(`expected 1 result, got ${body.results.length}`);
  }
  const [result] = body.results;
  if (result.id !== "found-earbuds") {
    throw new Error(`candidate id was not echoed, got ${result.id}`);
  }
  for (const field of ["metadata_probability", "final_score"]) {
    if (typeof result[field] !== "number") {
      throw new Error(`${field} was not a number`);
    }
  }
  const decisions = ["HIGH_CONFIDENCE", "POSSIBLE_MATCH", "LOW_CONFIDENCE"];
  if (!decisions.includes(result.decision)) {
    throw new Error(`unexpected decision ${result.decision}`);
  }
});

check("the real earbud pair clears the separation bar", async () => {
  const body = await post("/score", {
    query: lostEarbuds,
    candidates: [foundEarbuds],
  });
  const pct = Math.round(body.results[0].final_score * 100);
  if (pct < SEPARATION_PCT) {
    throw new Error(`earbud pair scored ${pct}%, expected >= ${SEPARATION_PCT}%`);
  }
});

check("an unrelated item stays under the separation bar", async () => {
  const body = await post("/score", {
    query: lostEarbuds,
    candidates: [unrelated],
  });
  const pct = Math.round(body.results[0].final_score * 100);
  if (pct >= SEPARATION_PCT) {
    throw new Error(`unrelated item scored ${pct}%, expected < ${SEPARATION_PCT}%`);
  }
});

let failed = 0;
for (const [name, fn] of checks) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(`     ${error.message}`);
  }
}

console.log(
  failed === 0 ? `\nAll ${checks.length} checks passed.` : `\n${failed} check(s) failed.`,
);
// Let the event loop drain rather than process.exit(): exiting while undici
// finalises its sockets trips a libuv assertion on Windows.
process.exitCode = failed === 0 ? 0 : 1;
