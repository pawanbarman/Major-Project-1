# Campus Lost & Found — Build Plan

Ten phases, ordered so the core product works before any polish. Each phase ends with a state you can actually click through, and a command that proves it.

Dependencies are expressed as "needs". Phase 0 is the only hard prerequisite for everything.

**Ordering rationale.** Core flows (post, browse, resolve, chat) are complete by phase 4. Forgot password lands at phase 5, immediately before the admin panel at phase 6, because an administrator-created account with no known password is unusable without it. Photo upload is last: it is an addition to a post form that already works without one.

**Framework note.** The project targets Next.js 16, not 15. `middleware.ts` is `proxy.ts` with a `proxy` export, request APIs are asynchronous, and no cache invalidation calls are used because every data-reading page renders per request via `await connection()`.

---

## Phase 0 — Scaffold, models, seed

**Goal.** A running Next.js app with a connected database and the full schema in place.

Needs: nothing.

Tasks:

1. Initialise Next.js 16 with the App Router, Tailwind, and TypeScript.
2. Install dependencies: `mongoose`, `bcryptjs`, `jose`, `nodemailer`.
3. Write `src/lib/db.ts` as a Mongoose connection singleton that reuses the global connection across hot reloads in development.
4. Define the four models: `User`, `Post`, `Conversation`, `PasswordResetToken`, with the indexes from `architecture.md` section 4.
5. Write `src/constants.ts` with the category and campus-location arrays.
6. Set up the environment file and validate that `MONGODB_URI` and `JWT_SECRET` are present at startup rather than failing later at first query.
7. Write `scripts/seed.mjs`: one administrator, eight sample users, twelve posts spread across both types, several categories, and multiple locations.

**Done when.** `npm run seed` completes twice without a duplicate-key error, and a script query returns the seeded counts.

Verify: `node scripts/seed.mjs` followed by a count query per collection.

---

## Phase 1 — Authentication core

**Goal.** Users can register, log in, log out, and are redirected appropriately.

Needs: phase 0.

Tasks:

1. `src/lib/auth.ts` — bcrypt hash and compare, and `jose` sign/verify for the session cookie.
2. `src/lib/session.ts` — `currentUser()`, `requireUser()`, `assertActive()`, each re-reading the user from the database so a suspension takes effect immediately.
3. Server actions: register, login, logout. Register is public and creates `source: 'self'`.
4. `src/proxy.ts` with a `proxy` export, protecting `/posts/new`, `/messages`, `/my-posts`, `/admin`.
5. `/login` and `/register` pages, including the shared form styling used again by the forgot-password pages.
6. On logout, clear the cookie rather than merely unlinking it.

**Done when.** A self-registered user reaches the feed, an unauthenticated visitor to `/posts/new` lands on `/login`, and a signed-out user cannot call any server action.

Verify: register, log in, refresh, log out, confirm `/posts/new` is blocked again.

---

## Phase 2 — Feed and post creation

**Goal.** The two headline flows work: creating a lost post, and creating a found post.

Needs: phase 1.

Tasks:

1. `src/lib/actions/posts.ts` with `createPost` — session check, field validation, save, then `redirect` to the new post. No cache invalidation is needed because the feed renders per request.
2. `/posts/new` with a lost/found toggle, category select, campus location select, date input, and an optional description.
3. `/` feed as a Server Component, with filters for type, category, location, and free-text search via `?q=`.
4. `src/components/PostList.tsx` and `PostCard.tsx`, written once and reused by the feed and the archive.
5. `/posts/[id]` detail page with the poster card and a "Message poster" placeholder button.

**Done when.** A new lost post and a new found post both appear at the top of the feed, survive a refresh, and are reachable through each filter combination.

Verify: create one of each type, then exercise every filter and confirm the result set narrows correctly.

---

## Phase 3 — Resolve, delete, archive

**Goal.** The end of the item lifecycle, as described: resolve into an archive, or delete.

Needs: phase 2.

Tasks:

1. `resolvePost` — poster-only. Sets `status: 'resolved'` and `resolvedAt`, then redirects.
2. `deletePost` — poster-only, soft. Sets `status: 'deleted'` and `deletedAt`.
3. `/archive` rendering resolved posts through the existing `PostList` component.
4. Restrict both actions to the post owner, returning an error rather than silently failing for non-owners.
5. A "My posts" view on the feed so an owner can reach their own posts for action.

**Done when.** A resolved post leaves the feed and appears in the archive; a deleted post appears in neither; and a non-owner sees neither action nor any way to trigger it.

Verify: resolve one post and delete another, then confirm the feed, archive, and direct URL all agree.

---

## Phase 4 — Private chat

**Goal.** Two people coordinate a return in a private thread.

Needs: phase 2.

Tasks:

1. `startConversation(postId)` — find-or-create keyed on `(postId, sorted participant ids)`. Refuse to create a thread between two users when neither owns the post.
2. `sendMessage(conversationId, body)` — participant-only, empty-body rejection, update `lastMessageAt`.
3. `/messages` conversation list ordered by `lastMessageAt`.
4. `/messages/[id]` thread page.
5. `ChatThread` client component polling `GET /api/conversations/[id]/messages` every 4 seconds, paused while the tab is hidden and stopped on unmount.
6. The polling route re-checks that the caller is a participant before returning anything.
7. Deleted-post stub in the thread so old conversations stay readable.

**Done when.** User A messages a post's owner, the message appears for both within one polling interval, and a third user cannot open or post into that thread by URL.

Verify: two browsers, one post. Confirm delivery, then confirm a third account is refused on both the page and the API route.

---

## Phase 5 — SMTP forgot password

**Goal.** Any account is recoverable by email.

Needs: phase 1. Independent of phases 2 to 4.

Tasks:

1. Verify the Brevo connection early with `transporter.verify()`, so a bad credential surfaces now rather than when a student is locked out. Note that a successful handshake does not prove the From address is accepted; send one real test message.
2. `src/lib/mail.ts` — lazily constructed transporter singleton, plus `sendPasswordResetEmail`. Honour `MAIL_MODE=log` by printing the link instead of sending.
3. `requestPasswordReset` — rate limit to three per hour per user via a count on the token collection, delete prior tokens, insert one, send, and clean up on send failure.
4. `/forgot-password` page returning one fixed response string regardless of whether the address exists.
5. `/reset-password?token=` page, public and excluded from middleware.
6. `resetPassword` — hash the token, find it unexpired, enforce a 10-character minimum and a difference from the current password, rehash, set `passwordChangedAt`, delete the token.
7. Extend `assertActive` to reject tokens issued before `passwordChangedAt`.
8. Link the flow from the login page.
9. Document the DKIM and DMARC setup steps in `README.md` as a launch blocker.

**Done when.** A real email arrives at a seeded inbox, the link sets a working password, the previous password stops working, and any session held before the reset is refused. An unregistered address produces the identical response.

Verify: run the full cycle against a live Brevo account with `MAIL_MODE=smtp`.

---

## Phase 6 — Admin panel

**Goal.** An administrator manages the user base.

Needs: phase 5.

Tasks:

1. `/admin` layout guarded by a role check in both the page and every action.
2. User table with search, showing source, role, status, and creation date.
3. Create user form: name, email, role, and an optional temporary password. Blank means generate a random 32-byte password, and that user resets by email.
4. CSV bulk import for the initial campus roster. Upload `email,name,role[,department,studentId,tempPassword]`; validate every row before writing, upsert by email so re-import updates rather than duplicates, offer a downloadable template, and report per-row success or failure.
5. Suspend and reactivate.
6. Promote and demote administrators, with a guard preventing an administrator from demoting themselves and locking everyone out.
7. `admin.ts` actions, each re-checking the caller's role server-side.

**Done when.** An administrator can create a user who immediately receives a working password, can import a roster from CSV, can suspend someone into immediate lockout, and a non-administrator cannot reach any of it.

Verify: log in as admin, create a user, import a two-row CSV, log in as an imported user, suspend them, confirm the next request is refused.

---

## Phase 7 — Photo upload

**Goal.** Optional photographs on posts.

Needs: phase 2.

Tasks:

1. Server action accepting a single file through `FormData`.
2. Write into `public/uploads` using a generated filename. Never derive the filename from user input, which would permit path traversal.
3. Validate at the trust boundary: MIME type against an allowlist, a size cap of roughly 5 MB, and a non-empty file check. Reject on any failure rather than trusting the client-declared type.
4. Render the photo on the card and the detail page, via `next/image` or a plain `img` if the external-domain configuration proves fussy.
5. Confirm the deployment target has a writable volume before relying on this.

**Done when.** A photo appears on a new post and renders on both the feed card and the detail page, while an oversized or wrongly-typed file is rejected with a clear message.

Verify: upload a valid image, then attempt a 6 MB file and a renamed `.exe`, and confirm both are refused.

---

## Phase 8 — Verification and deployment

**Goal.** Proven correct in one runnable script, and live.

Needs: phases 0 to 7.

Tasks:

1. Complete `scripts/smoke.mjs` as a single assert-based script covering: register, login, create a lost post, create a found post, open a conversation, send a message, poll as the other participant, resolve, assert the post has left the feed and is present in the archive, request a reset under `MAIL_MODE=log`, reset, assert the old password is rejected and the pre-reset session is dead, and attempt a foreign read of someone else's conversation and assert refusal.
2. Point the scripts at a dedicated test database.
3. Confirm Brevo DKIM and DMARC records are published and verified, and that the From address appears as the campus domain.
4. Production build, `next start` on a container or VPS with a persistent volume for `public/uploads`.
5. Real-data seed: the administrator account, the campus location list, and the initial roster.
6. README covering setup, environment variables, seeding, deployment, and the Brevo domain setup steps.

**Done when.** `node scripts/smoke.mjs` passes end to end on the test database, and the running production instance serves the campus.

Verify: the smoke script, then a manual pass over all six core flows in a browser.

---

## Phase 9 — Messaging bug-fix round

**Goal.** Fix the defects found in the messaging review: a second seeker on the same post cannot open a thread, the duplicate-key recovery path actually runs, the thread component stops showing stale messages, and the check suite matches the two-pane inbox again.

Needs: phases 0 to 4 (the chat feature being reviewed).

Findings that drive these tasks:

- **P0-1** — the unique compound index `{ post, participants }` is multikey over `participants`, so every conversation generates a `(post, owner)` key. A second, different seeker on the same post collides, `Conversation.create` throws `E11000`, the fallback `findOne` misses, and the redirect lands on `?c=undefined`, which the inbox answers with a 404.
- **P0-2** — the `E11000` catch requires `error instanceof mongoose.Error`, but Mongoose 9 rethrows the raw driver `MongoServerError`, so the catch re-throws and the double-click recovery is dead: a 500 instead of the winning thread.
- **P0-3** — `check-posts.mjs` still asserts the pre-redesign messaging: button label "Message the poster" (now "Chat with poster"), `/messages/<id>` redirect locations (now `/messages?c=<id>`), POSTs to the old thread URL, and a third-account GET that expected a direct 404 rather than a redirect.
- **P1-4** — `ChatThread` seeds state from props once, never re-syncs, does not re-check `stopped` after its fetch resolves, and never scrolls: a sent message stays invisible until the next poll, switching threads flashes the old one, a late response can overwrite the new thread, and long threads open at the top.
- **P1-5** — `startConversation` selects `post.status` and never reads it, so a crafted POST can open a thread on a deleted post that the page hides.
- **P2-6** — the proxy only verifies the JWT, so a suspended account reaches `assertActive`, which throws a plain `Error` and renders a 500 instead of signing the user out.
- **P2-7** — the inbox fetches first and marks read second, so a message arriving between the two is counted as read without ever being shown.

Tasks, in order (each phase has a gate before the next begins):

1. **Phase 1 — repair the check suite.** Add a `threadOf(location)` helper that reads the `c` search parameter; switch the three button-label assertions to "Chat with poster"; update the redirect assertions at lines 501, 505, 536, 569, and 629 to `?c=` form; repoint the send/empty/third-account POSTs at `/messages?c=<id>`; make the third-account GET follow the redirect and assert the final 404. The suite cannot go green without one app fix found during this phase: the root `loading.tsx` flushed the streaming shell before any page could run, so `redirect()` and `notFound()` mid-stream kept the HTTP status at 200 (Next 16 documents this: once the fallback renders, the status is committed, redirects become client-side, and `notFound()` only injects `noindex`). That broke every status assertion and left plain-HTTP clients with the skeleton instead of the page. The fix scopes the skeleton to the feed — `page.tsx` and `loading.tsx` move into `src/app/(feed)/`, exactly what `design.md` describes as the feed skeleton — so routes without a boundary hold the response until they resolve and return real 307/404 statuses. Gate: `npm run check:posts` green on the current code (31/31).
2. **Phase 2 — index and action fixes.** Add the second-seeker regression check first and watch it fail. Then give `Conversation` a scalar `pairKey` (`postId:sortedA:sortedB`) set by a `pre('validate')` hook, make it the unique index, and drop the compound one; look up by `pairKey` in `startConversation`; catch on `code !== 11000` without the `instanceof`; guard the null conversation before the final redirect; refuse deleted posts. Backfill `pairKey` on existing rows with a one-off script, then `Conversation.syncIndexes()`, recording `listIndexes()` before and after. Gate: `check:posts` green including the new regression, `check:unread` green.
3. **Phase 3 — thread and page fixes.** Key `ChatThread` by `selectedId`; re-check `stopped` after the fetch resolves; re-sync `initialMessages` in an effect; scroll to a bottom sentinel when messages change. Capture `openedAt` before the inbox fetch and mark read with it. Replace `assertActive` on the inbox with `currentUser` plus a login redirect so a suspended session is signed out rather than crashed. Gate: typecheck and lint clean, plus a manual pass (sent message appears at once, switching threads does not bleed, long threads open at the bottom, suspended account lands on login).
4. **Phase 4 — docs and full verification.** Rewrite the index paragraph in `architecture.md` for `pairKey`; add a dated `status.md` entry; run typecheck, lint, `check:unread`, and `check:posts`, and confirm the database ends at the seeded state with `pairKey_1` unique and no `post_1_participants_1`.

**Done when.** Two different seekers each hold their own thread on the same post, a lost race resolves to the winner's thread instead of a 500, the inbox shows a just-sent message immediately, and every check script is green against the repaired suite.

Verify: `npm run typecheck`, `npm run lint`, `npm run check:unread`, `npm run check:posts`.

---

## Phase 10 — Deferred polish

**Goal.** Smaller fixes found in review that do not change behaviour. Not scheduled; pick these up when convenient.

Needs: nothing.

Tasks:

1. **Redirect messages that never render.** `resolvePost` redirects to `/posts/[id]?resolved=1`, but the detail page reads only `?error=`, so the confirmation is dropped. `fail()` likewise redirects to `/posts?error=not-found` on the feed, which the feed page never reads. Render the `resolved` note on the post detail page, and either show the `not-found` message on the feed or redirect somewhere that explains it. Cosmetic only: every action still works, the user just sees no echo of the outcome.

**Done when.** Marking a post resolved shows a confirmation, and a post that cannot be found lands on a page that says so rather than the plain feed.

Verify: resolve a post and confirm the note appears; trigger the not-found path and confirm it is explained.

**Status.** Done. The post detail page now reads `?resolved=1` and renders a green "Marked as resolved. It is now in the archive." banner (`role="status"`); the feed reads `?error=not-found` and renders a "That post no longer exists, so there was nothing to change." banner. Verified over HTTP without a session: `/posts/<id>?resolved=1` renders the confirmation and `/posts?error=not-found` renders the notice. `typecheck` and `lint` clean.

---

## Phase 11 — Enable the ML match feature

**Goal.** The "Potential match · N%" badge actually appears on the feed locally. No code changes: the feature is switched off because `ML_SERVICE_URL` is unset, so `MATCH_ENABLED` in `src/lib/match.ts:17` is false and every later step degrades silently.

Needs: nothing. Independent of every earlier phase.

Tasks:

1. Add `ML_SERVICE_URL=http://localhost:8001` to `.env.local`. Optionally also `MATCH_PCT_THRESHOLD=40` and `ML_SERVICE_TIMEOUT_MS=15000`. Restart `next dev`: `match.ts` reads these once at import, so a changed value needs a restart, not a refresh.
2. Install and start the service. In `ml-service/`: `py -m pip install -r requirements.txt`, then `py -m uvicorn app:app --port 8001`. Confirm `GET /health` returns `{"status":"ok"}`.
3. Confirm it scores: `POST /score` with the two earbud items and check `results[].final_score` is a number. Text-only posts score on metadata alone (no photo means no image term); that is expected, not a fault.
4. Browse `/posts` signed in as the account that posted the lost item and confirm the found card carries the badge.

**Done when.** `/health` succeeds, `/score` returns a numeric `final_score`, and the badge renders on the feed.

Verify: `curl http://localhost:8001/health`; a manual `/score`; a two-account browse of `/posts`.

**Status.** Done. `ML_SERVICE_URL` set, service running on `:8001`, feed badges confirmed against the live seed data.

---

## Phase 12 — Validate the threshold and fix the extractor

**Goal.** The 40% default is confirmed or deliberately changed against a real pair, not guessed.

Needs: phase 11.

Tasks:

1. Read the `final_score` the service returns for the actual lost/found earbud pair. The displayed percentage is `round(final_score × 100)`.
2. If the pair lands under 40, fix the cause. Done: the extractor in `services/features.py` made every realistic pair score near zero, because `title_similarity` counted the "lost"/"found"/"my" filler, `_model` returned the first long word ("black", "found") as a model, and `time_similarity` needed the same day to score above 0.5. The fix strips filler from title tokens, extracts a model only from a letters-plus-digits token, gives date closeness a two-week decay, and compares titles and locations with the overlap coefficient (|A∩B| / min(|A|,|B|)) instead of Jaccard/equality, so a shorter restatement of the same place or item is not diluted. No retraining; the model and artifacts are unchanged.
3. Confirm an unrelated post (different category and location) stays below the threshold and shows no badge.

**Done when.** The chosen threshold and the observed score for the pair are recorded, and a non-match is confirmed to stay unbadged.

Result. Verified against the live seed data. The real earbud pair ("Golden ear buds" / found / "train upper seat" vs "Firebolt ear buds" / lost / "in a train seat") went 13.4% → 66.7%; the same-day synthetic pair 33.9% → 96.7%; unrelated pairs stay ≤1.1%. `MATCH_PCT_THRESHOLD=40` cleanly separates a genuine pair from an unrelated one, so no threshold change is needed. `self_test.py` and `http_smoke.py` both pass.

Verify: the number from `/score`, plus the visible badge for the pair and its absence on an unrelated item.

**Status.** Done. The earbud pair went 13.4% → 66.7% after the `features.py` fix; the 40% threshold is kept.

---

## Phase 13 — ML integration docs and ops notes

**Goal.** The next person does not follow a wrong variable name and conclude the feature is broken.

Needs: nothing (independent). Recommended alongside phase 11.

Tasks:

1. `ml-service/README.md`: rename `LEFTBEHIND_ML_SERVICE_URL` to `ML_SERVICE_URL` and `LEFTBEHIND_ML_TIMEOUT_MS` to `ML_SERVICE_TIMEOUT_MS`, and drop `LEFTBEHIND_ML_MATCHING_DEADLINE_MS`, which does not exist in `src/lib/match.ts`. Remove the Oak/Supabase framing, which belongs to a different project. Document the real cost caps (`MAX_REFERENCE_POSTS = 5`, `MAX_CANDIDATES = 100`).
2. Fold in the deployment notes worth keeping: the Hugging Face cache and its `HF_HOME` override, pre-warming the cache before traffic, the ~1.5–2 GB RSS budget, a single process scaled by replicas (never `--workers > 1`), `/health` as the readiness and liveness probe, and the contract that the caller treats every ML failure as "no image evidence" (null), exactly as today.
3. `architecture.md`: add a short section for the match feature — the env keys, feed-versus-detail behaviour, and that it degrades silently.
4. `status.md`: a dated change-log entry for this work.

**Done when.** The docs match `src/lib/match.ts` exactly.

Verify: `grep -r LEFTBEHIND` returns nothing.

---

## Phase 14 — Show the badge on the post detail page

**Goal.** The match percentage is visible on `/posts/[id]`, not only on feed cards. Chosen from the review; this is the page a user naturally opens to inspect an item.

Needs: phase 11.

Tasks:

1. In `src/app/posts/[id]/page.tsx`, when `MATCH_ENABLED && user && !isOwner && post.status === "open"`, fetch the viewer's own open posts of the opposite type, score this post against them with the existing `scoreFeed`, and read this post's own score.
2. Render a "Potential match · N%" line in the sidebar, reusing the amber badge style from `PostCard`.
3. Reuse `toMatchCandidate` and the `MATCH_PCT_THRESHOLD` gate; render nothing when ML is off or the score is below the threshold.

**Done when.** The poster of a lost item opening the matching found post sees the percentage; unrelated posts and an ML-off environment show nothing.

Verify: the matching pair shows the badge, an unrelated post does not, and stopping the service leaves the page clean with no error.

Note: reuse `scoreFeed` and `toMatchCandidate`; no new module or component.

---

## Phase 15 — `check:match` runnable verification

**Goal.** The match feature has a check like the other flows (`check:auth`, `check:posts`, and so on).

Needs: phases 11 and 14.

Tasks:

1. Add `scripts/check-match.mjs`: skip cleanly when `ML_SERVICE_URL` is unset; otherwise POST `/score` and assert the response shape and a `final_score`. Optionally drive `/posts` over HTTP and assert the badge text for a known matching pair.
2. Add a `"check:match"` script to `package.json`.

**Done when.** `npm run check:match` is green with the service up and skips with a zero exit when it is down.

Verify: run the script both ways.

**Status.** Done. `scripts/check-match.mjs` and the `check:match` script added. With the service up: 4/4 (health, `/score` shape, real earbud pair ≥ 40%, unrelated item < 40%). With `ML_SERVICE_URL` unset: prints a skip line and exits 0.

---

## Phase 16 — Harden the ML service tests

**Goal.** Lock the behaviour the app relies on with Python's standard-library `unittest` — no new dependencies, no logic changes. Borrowed from the TypeScript-port proposal, which we are not adopting.

Needs: phases 11 and 12.

Tasks:

1. Metadata parity: recompute `sigmoid(intercept + Σ coef·(x−mean)/scale)` from the joblib and assert it equals `pipeline.predict_proba()[1]` for fixed vectors; freeze one golden value.
2. Ensemble and decision: `meta=0.62, img=0.81 → 0.639`, `POSSIBLE_MATCH`; image absent → `final === meta`.
3. Threshold boundaries: exactly `0.70` and exactly `0.40`.
4. Bad input: a missing feature raises with the correct `missing` list; a non-numeric feature raises.
5. Image URL allowlist (pure functions): accept `res.cloudinary.com`; reject `http://`, `ftp://`, `data:`, look-alikes such as `res.cloudinary.com.evil.test`, and the `@` trick.
6. Image loading against a throwaway local `http.server`: a body over 10 MB is refused by the streaming counter, and redirects are refused.
7. `/health` answers without loading the metadata or image model.
8. Regression pin for our fix: the real earbud titles and locations ("Firebolt ear buds" / "in a train seat" vs "Golden ear buds" / "train upper seat") score ≥ 40%; an unrelated pair stays < 40%.
9. Extend `http_smoke.py` to cover the `/score` and `/predict` happy paths.

**Done when.** `python -m unittest` is green, and the regression test fails if the `features.py` fix is reverted.

Verify: `cd ml-service && python -m unittest discover`.

**Status.** Done. `ml-service/tests/` (23 tests, standard-library `unittest`, no new deps): metadata parity vs the joblib pipeline plus a frozen golden value, the 90/10 ensemble and `_decide` boundaries, bad-input reporting, the image URL allowlist, the 10 MB streaming cap and redirect refusal against a throwaway local `http.server`, and `/health` loading no model. The regression pin scores the real earbud pair at 58.5% (≥ 40%) and unrelated at ~0%; the pre-fix feature values score 0.15%, so a revert turns it red. `http_smoke.py` extended with a `/predict` happy path. Green: `python -m unittest discover` 23/23, `http_smoke.py` passes.

---

## Phase 17 — Matching-engine test harness

**Goal.** A runnable test runner for the new TypeScript matching modules, with no new framework.

Needs: nothing.

Tasks:

1. Add `tsx` as a devDependency.
2. Add `"test": "node --import tsx --test test/**/*.test.ts"` to `package.json`.
3. Create `src/matching/` and `test/`.

**Done when.** `npm test` runs and exits cleanly with no test files, and typecheck/lint stay green.

Verify: `npm run typecheck`, `npm run lint`, `npm test`.

**Status.** Done. `tsx` added as a devDependency; `npm test` runs `node --import tsx --test "test/**/*.test.ts"`; `src/matching/` and `test/` created. Empty run exits 0; typecheck and lint clean.

---

## Phase 18 — Similarity primitives

**Goal.** The pure, dependency-free similarity functions the rule-based scorer is built on.

Needs: phase 17.

Tasks:

1. `src/matching/similarity.ts`: `normalize`, `tokenize`, `hasValue`, `calculateTextSimilarity`, `calculateFieldSimilarity`/`calculateLocationSimilarity` aliases, `calculateDateSimilarity`.
2. `calculateTextSimilarity`: `null` when either side is empty; `1` on equal joined normalized strings; otherwise Jaccard over unique token sets.
3. `calculateDateSimilarity`: bucket on `|Δhours|` at 1/6/12/24/48; invalid date → `null`.
4. `test/similarity.test.ts`: Jaccard values, exact-match `1`, null-on-missing, every date boundary, invalid date.

**Done when.** Every branch is pinned by a test and both commands are green.

Verify: `npm test`, `npm run typecheck`.

**Status.** Done. `src/matching/similarity.ts` (`normalize`, `tokenize`, `hasValue`, `calculateTextSimilarity`, field/location aliases, `calculateDateSimilarity`) and `test/similarity.test.ts` (9 tests). Green: `npm test` 9/9, typecheck and lint clean.

---

## Phase 19 — Feature extractor

**Goal.** A single pure module mapping a populated Report/Item into the fixed-shape `FeatureVector` the scorer consumes. No scoring, no normalization, no snake_case.

Needs: phase 17.

Tasks:

1. `src/matching/featureExtractor.ts`: `FeatureField`, `FEATURE_FIELDS` (12, ordered, weights sum 1.0), `FeatureVector`, `extractFeatureVector(report)` exactly per spec.
2. `report.item` undefined or an ObjectId → all item-derived keys `null`; `location`/`time` still read from the report. Never throws. Structural input type accepts a Mongoose doc or a plain object.
3. `test/featureExtractor.test.ts`: fully populated; missing optionals → `null`; empty string → `null`; `item` undefined/ObjectId-like. (The `.populate("item")` case is dropped — there is no Item model in this app.)

**Done when.** Tests cover every key and the function is pure.

Verify: `npm test`, `npm run typecheck`.

**Status.** Done. `src/matching/featureExtractor.ts` (`FEATURE_FIELDS` 12 fields summing to 1, `FeatureVector`, `extractFeatureVector`) and `test/featureExtractor.test.ts` (6 tests; the `.populate("item")` case dropped). Green: 15/15 total, typecheck and lint clean.

---

## Phase 20 — ML feature mirror

**Goal.** A TypeScript port of `ml-service/services/features.py` — the attribute heuristics and the 11 snake_case pair features — sharing `normalize`/`tokenize` with phase 18 so the two feature layers are structured around one core.

Needs: phases 17 and 18.

Tasks:

1. `src/matching/mlFeatures.ts`: `COLORS`, `BRANDS`, `CONDITIONS`, `_UNIQUE_WORDS`, `_MODEL_RE`, `_SIZE_UNIT_RE`/`_SIZE_WORD_RE`, `_TITLE_STOP`, `_find_words`, `_model`, `_size`, `extractAttributes`.
2. `jaccard`/`overlap`/`attrSim`/`enumSim`/`locationSim`/`timeSim` replicating the Python exactly (`null`/`None` → `0.5`, overlap for titles, `1/(1+days/14)` time decay).
3. `buildPairFeatures(query, candidate)` → the 11 snake_case keys in `metadata.json` order via an exported `ML_FEATURE_ORDER`; header cross-references `features.py`; document that ML `unique_feature` ↔ engine `uniqueFeatures`.
4. `test/mlFeatures.test.ts`: attribute extraction plus parity pins (`overlap("Golden ear buds","Firebolt ear buds") = 0.6667`, `timeSim` 0/7/14d = `1.0/0.6667/0.5`, `enumSim` match `1.0` / both-absent `0.5`).

**Done when.** The mirror matches the Python values at the pinned points.

Verify: `npm test`.

**Status.** Done. `src/matching/mlFeatures.ts` (attribute heuristics + `jaccard`/`overlap`/`attrSim`/`enumSim`/`locationSim`/`timeSim` + `buildPairFeatures` with `ML_FEATURE_ORDER`) and `test/mlFeatures.test.ts` (10 tests). Parity confirmed against the real `features.py` on the earbud pair (category 1, title 0.6667, description 0.6, location 0.6667, time 1.0, model 0.5 — identical). Green: 25/25 total, typecheck and lint clean.

---

## Phase 21 — Report adapter

**Goal.** A bridge from the app's flat `Post`/`MatchCandidate` to the extractor's `{ item, location, dateTime }` shape, enriched by the phase 20 heuristics.

Needs: phases 19 and 20.

Tasks:

1. `src/matching/adapters.ts`: `toMatchReport(input)` → `{ item: { category, title, description, imageUrl, ...extractAttributes(title, description) }, location, dateTime }`.
2. The heuristics fill `color/brand/model/uniqueFeatures/condition/size` from title+description so the fallback scores on them instead of leaving them `null`.

**Done when.** A real `MatchCandidate` maps to a fully populated vector.

Verify: `npm run typecheck`.

**Status.** Done. `src/matching/adapters.ts` (`MatchReport`, `MatchReportInput`, `toMatchReport`) resolves effective category/location labels and fills `color/brand/model/uniqueFeatures/condition/size` via `extractAttributes`; `test/adapters.test.ts` (4 tests, incl. adapter→extractor round-trip). Green: 29/29 total, typecheck and lint clean.

---

## Phase 22 — Rule-based scorer

**Goal.** The deterministic scorer: weighted similarity with contradiction penalties, coverage and confidence.

Needs: phases 18 and 19.

Tasks:

1. `src/matching/ruleBasedMatcher.ts`: `CONFIDENCE_THRESHOLDS {high:0.7, medium:0.4}`, `CONTRADICTION_FACTOR 0.5`, `scoreToConfidence`, `compareField` (strict/fuzzy/missing, uniqueFeatures split on `[,;]+`), `compareImageField`, `buildSummary`.
2. `compareFeatureVectors(lost, found, { imageSimilarity })`: image participates only when a number `[0,1]` is supplied; strict contradiction contributes `-0.5`; coverage scaling below `MIN_EVIDENCE_WEIGHT 0.1`; clamp `[0,1]`; round to 4 dp.
3. `test/ruleBasedMatcher.test.ts`: identical → high; strict mismatch `-0.5`; missing excluded from denominator; coverage when weight `< 0.1`; clamp/round; image absent/`0.88`/`0.95`.

**Done when.** Every branch in the spec is pinned.

Verify: `npm test`.

**Status.** Done. `src/matching/ruleBasedMatcher.ts` (constants, `scoreToConfidence`, `compareField`, `compareImageField`, `buildSummary`, `compareFeatureVectors`) and `test/ruleBasedMatcher.test.ts` (11 tests: identical→high, strict contradiction `-0.5`, missing excluded, one-sided missing, coverage below 0.1, clamp/round, image absent/`0.88`/`0.95`, uniqueFeatures tokens). Green: 39/39 total, typecheck and lint clean.

---

## Phase 23 — Candidate discovery

**Goal.** Eligible candidates for a source report, adapted to the app's `Post` model.

Needs: phase 17.

Tasks:

1. `src/matching/candidateFinder.ts`: `findEligibleCandidates(post)` — opposite `type`, `status: "open"`, `poster != source.poster`, populated `.populate("item")`-equivalent. No community filter (single campus).

**Done when.** Typecheck clean; the query shape matches the app.

Verify: `npm run typecheck`.

**Status.** Done. `src/matching/candidateFinder.ts` (`SourceReport`, `buildCandidateQuery`, `findEligibleCandidates`) — opposite `type`, `status:"open"`, poster excluded, `poster` populated. `test/candidateFinder.test.ts` (4 tests on the pure query builder). Green: 43/43 total, typecheck and lint clean.

---

## Phase 24 — Ranking

**Goal.** Bounded, deadline-aware ranking with an optional image provider.

Needs: phases 21, 22, 23.

Tasks:

1. `src/matching/ranking.ts`: `rankMatches(report, candidates, { limit = 10, imageSimilarity = null })`.
2. Worker pool of 2 (never unbounded `Promise.all`); per-op memo of in-flight promises; one wall-clock budget `LOSTFOUND_ML_MATCHING_DEADLINE_MS` read at call time (default 5000); race + `finally` clear; provider throw/reject → `null`; sort desc, slice.
3. `test/ranking.test.ts`: bounded concurrency, deadline expiry still scores metadata-only, throw/reject degrade to `null`, sorted and limited.

**Done when.** Tests pin concurrency, deadline and failure behaviour.

Verify: `npm test`.

**Status.** Done. `src/matching/ranking.ts` (`rankMatches`, `RankableReport`, `ImageSimilarityProvider`, `RankOptions`, `RankedMatch`) — 2-worker pool, per-op promise memo on `${lostId}:${foundId}`, call-time `LOSTFOUND_ML_MATCHING_DEADLINE_MS` (default 5000), `raceBudget` with `finally` timer clear, provider throw/reject → null, expired budget skips new calls but still scores metadata-only, score-desc sort with index tiebreak, `slice(0, limit)`. `test/ranking.test.ts` (7 tests). Green: 50/50 total, typecheck and lint clean.

---

## Phase 25 — Image provider

**Goal.** The optional ML hook: an image similarity number or `null`, never a throw.

Needs: phase 17.

Tasks:

1. `src/matching/imageProvider.ts`: `null` when either item lacks an image URL; otherwise delegate to the existing ML client (`embedImage` + cosine); all failures → `null`.

**Done when.** Typecheck clean; no path throws.

Verify: `npm run typecheck`.

**Status.** Done. `src/matching/imageProvider.ts` (`cosineSimilarity` clamped to [0,1], `imageSimilarityProvider`) — null when either side lacks an image, loads the `Photo` bytes behind `/api/photo/<id>`, `embedImage` + cosine; missing/`bad` URL, DB error, or ML failure all → null. `test/imageProvider.test.ts` (6 tests). Green: 56/56 total, typecheck and lint clean.

---

## Phase 26 — Match model and persistence

**Goal.** Persist matches above the threshold and read them back with recomputed evidence.

Needs: phases 21, 24, 25.

Tasks:

1. `src/models/Match.ts`: `{ lostReportId → Post, foundReportId → Post, score, status }` with a unique compound index on the pair.
2. `src/matching/matchingService.ts`: `PERSISTENCE_THRESHOLD 0.6`; `findMatches` (skip `< 0.6`, skip an existing pair, store `score = round(score*100)`); `getMatchesForUser` (recompute evidence via `compareFeatureVectors(lost, found, {})` — no image — and strip `privateDetails`).
3. Injectable data-access deps so the tests run without a live database.
4. `test/matchingService.test.ts`: below-threshold not persisted, duplicate not re-created, stored score rounded, recompute omits image, `privateDetails` stripped.

**Done when.** Persistence is idempotent and the read path recomputes.

Verify: `npm test`.

**Status.** Done. `src/models/Match.ts` (ObjectId refs to `Post`, `score` as a percentage, `status` default `suggested`, unique compound index on the pair). `src/matching/matchingService.ts` (`PERSISTENCE_THRESHOLD 0.6`, `MatchRepository`, `MatchPairSource`, `findMatches`, `getMatchesForUser`, `stripPrivateDetails`); `ownerId` exported from `ranking.ts`; `privateDetails` added to `RankableReport`. `test/matchingService.test.ts` (5 tests). Green: 61/61 total, typecheck and lint clean.

Note: `Match` persistence and `getMatchesForUser` are not yet consumed by phases 27–28 (the preview route ranks on demand); they are the storage layer for a future saved-matches surface.

---

## Phase 27 — Preview route

**Goal.** An authenticated preview of a report's ranked matches.

Needs: phases 23, 24, 25.

Tasks:

1. `src/app/api/reports/[id]/matches/route.ts`: `GET`; `currentUser`; 404 on invalid/missing; 403 unless owner or admin.
2. Return `{ reportId, type, matches }` with `score: round(*100)`, `confidence`, `evidence`, `summary`, and the candidate report with `privateDetails` removed.

**Done when.** The route answers per spec for owner, admin, and outsider.

Verify: `npm run typecheck` plus a manual `curl`.

**Status.** Done. `src/app/api/reports/[id]/matches/route.ts` — `GET`, `currentUser` (401), invalid/missing id → 404, 403 unless owner or admin, ranks with `findEligibleCandidates` + `rankMatches` (`limit 10`, `imageSimilarityProvider`), returns `{ reportId, type, matches }` with `score` as a percentage, `confidence`, `evidence`, `summary`, and the candidate as a client-safe `toCardData` view (no `embedding`/`privateDetails`). Verified live (dev server + DB): owner 200 (`3 matches, top 60% medium`), other 403, anon 401, bad id 404, missing 404, admin 200. Temp script removed; typecheck and lint clean.

---

## Phase 28 — Fallback wiring

**Goal.** The rule engine runs whenever the ML service cannot score, so badges survive an ML outage.

Needs: phases 21, 22, 24.

Tasks:

1. Introduce an always-on `MATCHING_ENABLED`; `scoreFeed` tries the ML service first and falls back to the rule engine (best score per candidate, `0..1`).
2. Update `(browse)/page.tsx` and `[id]/page.tsx`; confirm no other `MATCH_ENABLED` importers remain.

**Done when.** With the ML service reachable the scores are unchanged; with it unreachable, badges still render.

Verify: `npm run check:match`, then browse `/posts` with `ML_SERVICE_URL` pointed at a dead port.

**Status.** Done. `src/matching/fallback.ts` (`scoreWithEngine`, `EngineScoreInput`) — pre-extracts vectors, opposite-type pairs only, best score per candidate. `src/lib/match.ts`: `MATCHING_ENABLED = true` (replaces `MATCH_ENABLED`); `scoreFeed` returns a non-null `Map`, tries `scoreWithMl` first and falls back to `scoreWithEngine` when the ML service is unconfigured or fails. Both pages switched to `MATCHING_ENABLED`; no `MATCH_ENABLED` importers remain. `test/fallback.test.ts` (4 tests). Green: 65/65 total, typecheck and lint clean. Live: `npm run check:match` 4/4 (ML unchanged), and a `ML_SERVICE_URL`-dead dev server still badged `/posts` (`2 badge(s)`); temp scripts removed.

---

## Phase 29 — Docs

**Goal.** The engine's behaviour is written down where the next person looks.

Needs: phases 17 to 28.

Tasks:

1. `src/matching/README.md`: deterministic and metadata-first; `null` image evidence excludes the image field; `[0,1]` internally, `0–100` for storage/display; confidence `0.70/0.40`.
2. A short pointer in `architecture.md`.

**Done when.** The summary and pointer exist and match the code.

Verify: read-through against the exports.

**Status.** Done. `src/matching/README.md` — when it runs (fallback), the three-stage pipeline, module map, scoring rules (missing excluded, `-0.5` contradictions, `0.9/0.4` text grades, optional image, coverage below `0.1`, clamp/4dp), `[0,1]` internal vs `0–100` storage/display, `0.70/0.40` confidence, ranking/persistence constants, and the tests. `architecture.md`: section 12 fallback bullet + stack row and the "optional" note updated. Read-through against the exports done.

---

## Phase 30 — Final verification

**Goal.** One clean pass over the whole engine.

Needs: phases 17 to 29.

Tasks:

1. `npm run typecheck`, `npm run lint`, `npm test`, then a live signed-in browse with the ML service up and again with it down.

**Done when.** All commands are green and the fallback is proven live.

Verify: the four commands plus the two browses.

**Status.** Done. `npm run typecheck`, `npm run lint`, `npm test` (65/65) all green, and `npm run check:match` 4/4. Live, signed-in `/posts` badged matches with `ML_SERVICE_URL` pointing at the live service (`2 badge(s)`) and, earlier in phase 28, with it pointed at a dead port (`2 badge(s)`) — the engines are interchangeable at the feed. One detective note: the initial live ML-up browse showed no badges because the temp check script's form helper let a hidden `type` field override the submitted value (both posts were created as `lost`); the app code was correct. Temp scripts removed. Phases 17–30 are complete.

---

## Decisions and non-goals

- The ML service **stays Python**. The proposed TypeScript / `@huggingface/transformers` port is rejected: as written it drops the three things the app depends on — feature extraction, `/embed`, and batch `/score` — and would not materially simplify deployment. We adopt only its test plan (phase 16) and its operational notes (phase 13).
- The TypeScript **rule-based** matching engine (phases 17–30) is a deterministic fallback, not a second ML model: it runs only when the ML service cannot score, is metadata-first, and takes image similarity as optional extra evidence. It supersedes the earlier blanket "no TS port" note for the *caller* only: phases 28 changes `src/lib/match.ts` to fall back to this engine when the service is unreachable. The Python ML service still owns feature extraction, `/embed`, and batch `/score`.
- The engine keeps the spec's "Report" vocabulary (`lostReportId`/`foundReportId`, `/reports/[id]/matches`) mapped onto the app's `Post` model through an adapter; no `Report`/`Item` collection is introduced.
- No `communityId` (single campus), no `Notification` docs or notification UI, and no DB-driven weights or thresholds — those stay code constants.

---

## Core flow traceability

| Flow from the brief | Covered by |
|---|---|
| Login as an administrator-created account, or self-register | Phase 1, phase 6 |
| View the feed of lost and found items | Phase 2 |
| Create a lost post with description and optional photo | Phase 2, phase 7 |
| Create a found post with details and a photo | Phase 2, phase 7 |
| Open a private chat and coordinate the return | Phase 4 |
| Mark resolved into a historical archive | Phase 3 |
| Delete entirely | Phase 3 |
| Administrator manages and moderates users | Phase 6 |