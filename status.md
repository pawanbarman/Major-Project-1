# Campus Lost & Found — Status

Last updated: 2026-10-12

Legend: `[x]` done · `[~]` in progress · `[ ]` not started · `[!]` blocked

Updated at every phase change: when a phase starts, when it completes, or when a blocker appears.

---

## Summary

| # | Phase | State | Verify |
|---|---|---|---|
| 0 | Scaffold, models, seed | [x] | Verified: seed runs twice cleanly, 8 users, 13 posts, all indexes present |
| 1 | Authentication core | [x] | Verified: 6 auth checks pass, proxy redirects, nav switches on a real session |
| 2 | Feed and post creation | [x] | Verified: 7 post checks pass, filter counts match Atlas exactly, text search returns the right posts |
| 3 | Resolve, delete, archive | [x] | Verified: 13 post checks pass, resolved leaves the feed for the archive, deleted leaves both, non-owner refused with an error |
| 4 | Private chat | [x] | Verified: 21 checks pass, delivery both ways inside one poll, third account refused on page and route, withdrawn post keeps its thread |
| 5 | SMTP forgot password | [x] | Verified: 31 checks pass, Brevo accepts the credentials, the reset sets a working password and kills older sessions |
| 6 | Admin user management | [x] | Verified: 19 checks pass, create and import both produce working accounts, suspension takes effect on the next request, self demotion and self suspension are refused |
| 7 | Photo upload | [x] | Verified: 5 upload checks pass DB-free, 8 HTTP checks pass against the live server, 31 post checks still pass, uploads dir and database return to seed state |
| 8 | Verification and deployment | [ ] | |

Current phase: 7 complete. Phase 8 next.











































---

## Done

| Item | Detail |
|---|---|
| Requirements clarified | Campus community, four core flows, admin moderation |
| Key decisions made | Auth, chat delivery, photo storage, i18n, SMTP provider, ERP question resolved as admin-created accounts |
| `architecture.md` | Stack, four collections, auth, 13 routes, Brevo setup, constraints, admin account creation |
| `plan.md` | Nine phases with dependencies, done-when conditions, verification steps |
| `status.md` | This file |
| Phase 0: scaffold | Next.js 16.3.8 App Router, Tailwind v4, TypeScript, `src/` layout |
| Phase 0: dependencies | `mongoose`, `bcryptjs`, `jose`, `nodemailer` installed |
| Phase 0: database layer | `src/lib/db.ts` lazy singleton with fail-fast URI check |
| Phase 0: models | `User`, `Post`, `Conversation`, `PasswordResetToken` with planned indexes |
| Phase 0: constants | `src/constants.ts` with categories and campus locations |
| Phase 0: seed script | `scripts/seed.mjs`, idempotent, 8 users and 13 posts |
| Phase 0: env template | `.env.example`, with `.env.example` un-ignored in git |
| Verification | `npm run build`, `npm run typecheck`, and `npm run lint` all pass |
| npm scripts | Rewritten to invoke binaries through `node`, so they work from the ampersand path |
| Phase 0: verified against Atlas | `.env.local` created with the supplied URI plus a generated `JWT_SECRET`; seed idempotent; 10 open, 2 resolved, 1 deleted; feed and text indexes created |
| Phase 1: password handling | `src/lib/auth.ts`, bcryptjs v3 named `hash` and `compare`, 10-character minimum |
| Phase 1: session | `src/lib/token.ts` signs and verifies HS256 JWTs; `src/lib/session.ts` sets and clears an httpOnly, sameSite lax, secure-in-production cookie with a 7-day expiry |
| Phase 1: server-side guards | `assertActive` and `assertAdmin` re-read the user on every call, so a suspension takes effect immediately |
| Phase 1: route protection | `src/proxy.ts` redirects unauthenticated visitors on protected routes and blocks non-admins from `/admin` |
| Phase 1: pages | `/login`, `/register`, session-aware navigation, landing page |
| Phase 1: checks | `scripts/check-auth.mjs`, 6 assertions covering hashing, password policy, token round trip, tampering, staleness, and a real registration |
| Phase 1: verified | Proxy returns 307 to `/login` for `/messages`, `/admin`, `/posts/new`. Navigation shows only public links when signed out, and the name, item, message, and admin links plus sign out when a real session cookie is present. `/admin` then reaches the router instead of being redirected, so the guard passes an administrator through |
| Phase 2: create action | `src/lib/actions/posts.ts` validates type, title, description, category, location, and a non-future date, then redirects to the new post |
| Phase 2: feed | `/` lists open posts newest first, capped at 30, with `type`, `category`, `location`, and `q` filters. Tabs are links, the rest is one GET form, so no JavaScript is needed to filter |
| Phase 2: search | Uses the existing text index on `{ title, description }` via `$text`. Verified live: `?q=earbuds` returns exactly the two earbud posts |
| Phase 2: components | `PostCard`, `PostList`, and `PostFilters`; shared date formatting in `src/lib/format.ts` |
| Phase 2: create page | `/posts/new`, radio for lost or found, native date input bounded to today, category and location selects |
| Phase 2: detail page | `/posts/[id]`, populated poster without email, resolved badge, and a stub for deleted posts so existing conversations survive |
| Phase 2: checks | `scripts/check-posts.mjs`, 7 assertions driving the real server over HTTP: register, sign in, publish, store, render, appear in feed and search, reject an empty title, reject a future date, and compare filter counts against the database |

**Two bugs found and fixed in phase 2.** First, `await connection()` opts a page out of prerendering but does not open the MongoDB socket, so model calls queued in the Mongoose buffer and every data route failed with `buffering timed out after 10000ms`. Pages that only read the session were unaffected, which is why phase 1 stayed green. `src/lib/ready.ts` now awaits both, and lives outside `db.ts` so plain-Node check scripts can still import the connection on its own. Second, Mongoose 9 removed the `FilterQuery` type; `QueryFilter` replaces it and is generic, so filter values are now narrowed against the category and location constants instead of being passed through as free strings. That also stops unexpected values reaching the query.

**One check script constraint worth keeping.** `scripts/check-posts.mjs` asserts against the raw `posts` and `users` collections rather than the Mongoose models, because the models import through the `@/` alias and plain Node cannot resolve it. It drives the server over HTTP for everything else. It extracts hidden fields per form rather than per page, because the detail page carries two separate actions, and it restores the session cookie in a `finally` so one failed check cannot silently sign the rest of the run in as the wrong account.

| Phase 3: resolve | `resolvePost` sets `status: resolved` and `resolvedAt`, then redirects back with `?resolved=1` |
| Phase 3: delete | `deletePost` is a soft delete, setting `status: deleted` and `deletedAt` |
| Phase 3: authorization | The owner check and the open-status check both sit inside the update filter, so each transition is one atomic write that cannot be raced by a second request. A failed match triggers a single read purely to report why: `forbidden`, `not-open`, or `not-found` |
| Phase 3: error reporting | Refusals redirect to the post with `?error=`, and the detail page maps the code to a sentence. No client state needed, and it works without JavaScript |
| Phase 3: owner controls | `PostOwnerActions`, rendered only to the owner of a still-open post. Deleting asks for confirmation |
| Phase 3: archive | `/archive`, public, resolved posts newest first, reusing `PostList` through the shared `toCardData` mapper |
| Phase 3: my posts | `/?mine=1` lists every post by the signed-in account regardless of status, so resolved and deleted posts stay reachable. Signed out, it falls back to the ordinary feed rather than erroring |
| Phase 3: navigation | Archive is public; My posts is signed-in only |
| Phase 3: checks | Six new assertions: resolve leaves the feed and enters the archive, delete leaves both, a resolved post offers no controls, a stale control is refused with `not-open`, a non-owner is refused with `forbidden` while the post stays untouched and no controls render, and my posts lists exactly the account's own posts |

**One bug found and fixed in phase 3.** The owner controls rendered for the owner of any post that was not deleted, including resolved ones. Both buttons were dead by then, because both actions require `status: open` in the update filter and would answer `not-open`. The controls are now gated on `status === "open"` as well as ownership. Found by the check, not by reading the code.

**Lifecycle verified end to end.** A resolved post leaves the feed, appears in the archive, keeps its detail page with a Resolved badge, and offers no further changes. A deleted post appears in neither the feed nor the archive, and its detail page shows the withdrawn stub so any conversation about it survives. After the run the database held the same 13 posts and 8 users as the seed, with zero rows left behind.

| Phase 4: start a thread | `startConversation` find-or-creates on `{ post, participants }`. Participants are always stored sorted by id, because the unique index is on the array and unsorted inserts would miss it and create duplicates |
| Phase 4: duplicate click | The loser of a simultaneous create catches the `11000` duplicate-key error and re-reads the winner's thread |
| Phase 4: refusal | The target of a new thread is always the post's owner, so a thread between two non-posters cannot be constructed. Messaging your own post is refused with `own-post` |
| Phase 4: send | `sendMessage` matches on `{ _id, participants }` and updates in one operation, pushing the message and moving `lastMessageAt`. Empty or whitespace-only bodies are refused with `empty` |
| Phase 4: non-disclosure | A non-participant gets the same answer as a missing thread, on the page (404) and on the polling route (404), so a URL cannot be used to discover that a conversation exists |
| Phase 4: polling route | `GET /api/conversations/[id]/messages`, participant-checked independently of the page. Uncached by default in Next 16, so no cache configuration |
| Phase 4: thread view | `ChatThread` polls every 4 seconds, sends nothing at all while the tab is hidden, and clears its timer on unmount |
| Phase 4: inbox | `/messages`, signed-in only, newest activity first, showing the other participant, the post title, and the last message |
| Phase 4: thread page | `/messages/[id]` with the post summary, the withdrawn note when the post is deleted, and a send form that works without JavaScript |
| Phase 4: sharing | `toChatMessages` in `src/lib/chat.ts` labels messages for the page and the route identically, so both sides agree on which messages are mine |
| Phase 4: checks | Eight new assertions: only non-owners get the message button, messaging your own post is refused, find-or-create returns the same thread, a message reaches both participants and the polling route with the correct mine flag, an empty message is refused, a third account is refused on the page and the route and cannot post, anonymous polling is 401, and a withdrawn post keeps its thread readable |
| Phase 5: mail transport | `src/lib/mail.ts` holds a lazily built Brevo transporter on `smtp-relay.brevo.com:587`, STARTTLS, cached on `globalThis` so a missing credential only breaks mail |
| Phase 5: log mode | `MAIL_MODE=log` prints the reset link instead of sending, so the whole flow is testable with no provider and no accidental mail |
| Phase 5: request | `requestPasswordReset` counts the user's tokens from the last hour, refuses past three, inserts one 30-minute token, sends, and deletes the token if the send failed |
| Phase 5: fixed reply | Every outcome returns "If an account exists for that address, a reset link is on its way." Unknown addresses, suspended accounts, and rate-limited users all get the same string, so the form cannot be used to find out who is registered |
| Phase 5: request form | `/forgot-password`, public, and linked from the login page |
| Phase 5: reset | `/reset-password?token=`, public and not in the proxy matcher. `resetPassword` hashes the token, requires an unexpired match, enforces the 10-character minimum and a different password, rehashes, sets `passwordChangedAt`, and spends the token |
| Phase 5: session invalidation | Reusing the `isTokenStale` check from phase 1, so every cookie issued before the reset stops working without any new code |
| Phase 5: transport check | `npm run check:mail` calls `verify()` and prints the two usual credential mistakes on failure. It sends nothing |
| Phase 5: checks | Ten new assertions: the link sets a working password, the old one stops working, the link cannot be spent twice or after expiry, a tokenless link is refused, the same password is refused, a session held before the reset is refused, the request form answers identically for any address, the limit holds at three an hour, and a two-hour-old token does not use up a place |
| Phase 5: docs | `README.md` replaced the create-next-app boilerplate with real setup, the command list, the env keys, and the DKIM and DMARC steps as a launch blocker |
| Phase 7: upload helper | `src/lib/upload.ts`: 5 MB cap, magic-byte type detection (never `file.type` or the filename), sharp decode, re-encode to WebP q80, EXIF orientation baked, 1600 px long-edge cap, UUID filename, `mkdirSync(recursive)` |
| Phase 7: action | `createPost` accepts an optional `photo` through FormData and stores the returned URL; every photo error reaches the form as its own message |
| Phase 7: form | `/posts/new` gains a file input with `accept` hinting at JPEG/PNG/WebP; the input is UX, the server stays the boundary |
| Phase 7: config | `experimental.serverActions.bodySizeLimit: '8mb'` — confirmed against the Next 16 docs and `config-shared.d.ts`; the action enforces the real 5 MB cap with a friendly message |
| Phase 7: render | `photoUrl` flows through `toCardData` to `PostCard` (lazy thumb) and the detail page (full photo), plain `img`, no query changes needed |
| Phase 7: dependency | `sharp@^0.35.5` declared in `package.json`. It was already in the tree as an optional dependency of `next` (required for Next's own image optimization); declaring it prevents a phantom import |
| Phase 7: unit checks | `scripts/check-upload.mjs` runs `savePhoto` directly with no server and no database: valid JPEG becomes a smaller WebP within 1600 px, >5 MB refused, renamed `.exe` refused by magic bytes, magic-bytes-with-corrupt-body refused by the decoder, empty/absent treated as no photo |
| Phase 7: HTTP checks | `scripts/check-photos.mjs` drives the real server end to end: 8 checks pass. Upload stores a smaller WebP, served at its URL, rendered on the card and the detail page; oversize, `.exe`, and corrupt bodies are refused leaving no file and no row; an empty input creates a plain post; cleanup restores seed state |
| Phase 7: closed | `check:upload` 5/5, `check:photos` 8/8, `check:posts` 31/31 after the change, lint and typecheck clean, `npm run build` green, uploads dir empty after the run |

**Two test-harness bugs fixed, both from forms that look alike.** The post detail page now carries three forms that all post a `postId`, so identifying an owner control by "has a postId field" started matching the new message button. Controls are now matched on their button label. Separately, several checks reused a scraped form without repointing its `postId`, so they silently acted on the wrong post; one of them reopened an existing thread instead of creating a new one and reported a false failure. Both were test defects, not application defects, and both are now asserted explicitly.

**Chat verified end to end.** One message sent by a non-owner is visible to both participants on the thread page and through the polling route, with the `mine` flag correct for each side. A third account gets 404 on the page, 404 on the route, and cannot post into the thread. A conversation about a withdrawn post stays readable and keeps polling, with the page saying the post was withdrawn.

**One deliberate simplification.** Sending a message redirects, so the thread page reloads rather than appending in place. Incoming messages arrive by polling either way, and the phase 2 to 3 `?error=` pattern is reused unchanged, so the alternative would be client state purely to avoid one page load. Revisit if the reload is felt in use.

**Bug found and fixed in phase 1.** `passwordChangedAt` was compared against the JWT `iat` claim at millisecond precision, but `iat` only has second precision. A password change recorded at `T.750` therefore invalidated a token issued at `T.000`, which meant every newly registered account was logged out the moment it was created. Both sides are now floored to whole seconds in `isTokenStale`, and the check asserts the same-second case explicitly so it cannot regress.

**Credentials verified against the live provider, and a real message delivered.** `npm run check:mail` with `MAIL_MODE=smtp` completes an SMTP handshake with Brevo, so the login and the SMTP key are correct and the 535 trap has been ruled out. A real password-reset mail was then delivered end to end to a live Gmail inbox, and a registered account received a working one-click link.

**The sending domain is not a campus domain, by choice of the owner.** Brevo silently rewrote the configured From `noreply@example.edu` to `r21002774@gmail.com`, its own authenticated account, exactly as `architecture.md` warns. The owner chose to ship on the Brevo account address rather than authenticate a campus domain, so `MAIL_FROM` is now `Campus Lost & Found <r21002774@gmail.com>`. Students therefore see a personal Gmail address on a password-reset mail. It works, it is not phishing-proof, and if a campus domain is ever added the only change needed is `MAIL_FROM` plus the DKIM records.

**Owner login.** `hillclicks@gmail.com` is a real student account created during the live mail test and kept deliberately by the owner as their own login for using the site. The password is the one they set through the reset link; it is not a seeded or shared credential. This makes the seeded count 9 users rather than 8, and the check scripts are unaffected because they match on a `check-` prefix.

**Two design errors in the plan, found and fixed.** Phase 5 as written said to count the user's recent tokens and refuse past three, and also to delete that user's prior tokens before inserting the new one. Those two instructions cannot both hold: deleting first pins the count at one, so the limit is unreachable and the rate limiting is decorative. The check proved it, refusing the fourth request only after the delete was removed. Older tokens are now left in place, the TTL index clears them, and each token is single use, so an older emailed link only ever spends its own request. `architecture.md` and this file were corrected to match.

**A second one, found by the same test run.** `isTokenStale` compares whole seconds, so a cookie minted in the same second as a reset was still considered valid, which is exactly the cookie a reset exists to kill. The change stamp is now rounded up to the next second boundary. Registration still uses `Date.now()`, so the phase 1 same-second bug cannot return. The live test confirmed the fix, with `passwordChangedAt` landing on `18:17:57.000` rather than a sub-second value.

**Deliberate simplification.** Reset links are not invalidated when a newer one is issued, so several can be live at once. That is the same behaviour as most large providers, and it is what makes the count-based limit work without a second store.

**Two environment adjustments made during phase 1.** Mongoose is CommonJS, so the models import it as a default export and destructure `Schema`, `model`, and `models`; the named-import form breaks under Node's ESM loader and breaks the runnable checks. And the model types use `HydratedDocument<InferSchemaType<...>>`, because plain `InferSchemaType` has no `_id`.

**Decisions locked.** Changing any of these means updating `architecture.md` first.

| Decision | Choice | Why |
|---|---|---|
| Authentication | Local bcrypt + JWT cookie, accounts created by admin or self-registered | No ERP system is involved |
| Initial passwords | Random, recovered via forgot password | No shared default password in circulation |
| Chat delivery | Polling every 4 seconds while the tab is visible | Works on any host, no extra infrastructure |
| Photo storage | Local disk under `public/uploads`, compressed to WebP (1600 px, q80); original discarded | No bucket, no credentials, no cost; a compressed single file serves card and detail |
| Languages | English only, single locale | Retrofitted later at low cost |
| Email provider | Brevo SMTP relay, `smtp-relay.brevo.com:587` | Chosen by user |
| Password reset | One-click emailed link, single use, 30-minute expiry | One page, one action, no code entry |
| Deployment | Node server or container with a persistent volume | Forced by local photo storage |
| ORM | Mongoose | MongoDB Atlas |
| Framework version | Next.js 16, not 15 | Scaffold installed 16.3.8 |
| Cache invalidation | None. Every data page uses `await ready()` | Renders per request, so no stale data and no invalidation logic |
| Route protection | `src/proxy.ts` | `middleware.ts` is renamed in Next 16 |
| Admin account creation | Single-account form **and** CSV bulk import | Both, per user decision |
| Resolving and deleting | Poster only, no admin override | `plan.md` never scheduled an admin override for posts; phase 6 manages users, not posts. Adding it would be unrequested scope, so it is offered rather than assumed |
| Reset link lifecycle | Older links are left live rather than cancelled when a new one is issued | Cancelling them pins the token count at one, which makes the rate limit unreachable |

---

## In progress

Nothing. Phase 8 is next.

**Phase 7 closed.** A photo can be attached to a post: it is capped at 5 MB, typed by magic bytes, decoded by sharp, re-encoded to WebP q80 within 1600 px with EXIF orientation baked in, and stored under a UUID name, so no client-declared type or filename ever reaches the filesystem. The original is discarded. The card and the detail page render the stored WebP; the feed needed no query change. Two check-harness findings worth keeping:

- A stale dev server that survived an earlier `taskkill` was serving port 3000 while `next build` overwrote `.next`, which corrupted its server-action manifests and made every action POST return 500. When actions 500 for no reason, check whether a second dev server is running before blaming the code.
- On Windows, a file just written and then read by `sharp` from a path cannot be deleted immediately: libvips holds the handle until GC. The checks now pass `readFileSync` bytes to sharp instead of a path, and deletion retries with a loud failure instead of a silent catch, so the harness can never report success while leaving fixtures behind.

Notes carried into phase 8:

- `scripts/smoke.mjs` is the remaining planned work, then deployment. `check:photos` and `check:upload` already cover the phase 7 surface; the smoke script should fold a photo upload into its post-creation step rather than duplicating these suites.
- The deployment target must have a writable volume for `public/uploads`; the existing risk table entry stands.
- The Atlas whitelist is now `0.0.0.0/0`, set by the owner to restore connectivity. See the blockers section.

---

## To do

1. Phase 8: `scripts/smoke.mjs` over every core flow, then production build, deployment, and the real-data seed.

---

## Blockers

None.

**Resolved: Atlas was unreachable from this machine.** The owner set the Atlas IP whitelist to `0.0.0.0/0`, which restored connectivity and let `check:photos` run. The cluster is now reachable from any address, so the database credentials are the only gate; acceptable while the owner holds them, but narrowing the whitelist again (or using Atlas's network access list with the campus ranges) is worth doing before real student data lands.

**Accepted by the owner: the sending domain is a personal Gmail address.** Brevo rewrites any unauthenticated From to the account it can authenticate, so reset mail arrives as `Campus Lost & Found <r21002774@gmail.com>`. The owner chose this over authenticating a campus domain. It is functional and verified, but a password-reset mail from a personal address is a weak signal, and Gmail or Outlook may treat it as suspicious. Authenticating the campus domain in Brevo and changing `MAIL_FROM` is the fix whenever that is wanted; the steps are in `README.md`. Until then this is a standing weakness, not a bug.

**Worked around: the ampersand in the project path.** `F:\Lost&Found` breaks npm's Windows shims. Windows runs `.cmd` shims through `cmd.exe`, which treats `&` as a command separator, so bare `next`, `eslint`, and `tsc` in a script resolved to `F:\next\...` and failed.

A rename to `Lost-and-Found` was attempted and rejected by the operating system: the agent process holds that directory as its working directory, so the folder cannot be renamed while this session is open. Rather than leave the project unusable, every script in `package.json` now invokes its binary through `node` by relative path, for example `node node_modules/next/dist/bin/next dev`. That works from the current path, and `npm run dev`, `npm run build`, `npm run start`, `npm run lint`, and `npm run typecheck` are all verified working.

`npm exec` and `npx` remain broken from this path. Neither is needed day to day. Renaming the folder after this session ends is still worthwhile, at which point the scripts can be reverted to the plain forms.

---

## Risks and watch items

These are not blockers today but will stop a launch if ignored.

| Risk | Impact | Addressed in |
|---|---|---|
| Brevo sending domain not DKIM-authenticated | Brevo rewrites the From to its own account address; students see `r21002774@gmail.com` on a reset mail and may treat it as phishing | **Accepted by the owner.** `MAIL_FROM` set to that address. Authenticating a campus domain is the upgrade; steps in `README.md` |
| SMTP key confused with the v3 API key | `535 Authentication failed`, password reset silently broken | Cleared. `npm run check:mail` authenticates against the live provider |
| Deployment host has no writable volume | Photo upload fails at runtime | Phase 7, phase 8 |
| Several reset links live at once | A leaked older link stays usable until it expires | Accepted. Cancelling older links makes the rate limit unreachable |
| New thread on a withdrawn post | A stranger can still open a thread about a post nobody can see | Known and accepted. Existing threads must stay readable; blocking new ones was left out as unrequested scope |
| No admin post moderation | Only a poster can resolve or delete their own post, so an admin cannot hide an abusive post on someone's behalf | Not scheduled in `plan.md`. A decision for the owner; not built |
| Ampersand in the project path | Every npm script failed on Windows | Worked around in `package.json`; folder rename still recommended |
| `public/uploads` written at runtime | Requires a persistent volume, not serverless | Phase 7, phase 8 |
| Atlas whitelist open to `0.0.0.0/0` | Database reachable from any address; credentials are the only gate | Set by owner to restore connectivity. Narrow before real student data lands |
| Orphaned upload if `Post.create` fails after a write | Stray file on disk, no data corruption | Accepted. Sweep by mtime if the volume ever fills |
| Compression quality fixed at WebP q80, 1600 px | A very detailed photo loses fine texture | Accepted; both numbers are two constants in `src/lib/upload.ts` |

**Accepted, no action planned.** `npm audit` reports 5 high-severity advisories, all inside the ESLint toolchain (`braces`, `fast-glob`, `micromatch` via `eslint-config-next`). They are build-time only and never execute in production. The offered fix is a semver-major downgrade to `eslint-config-next` 14.2.35, which is worse, so it is not applied.

---

## Open decisions

None.

---

## Change log

| Date | Change |
|---|---|
| 2026-10-12 | Rule-based matching engine (plan phases 17–30) closed and deployed. A deterministic TypeScript engine in `src/matching/` (feature extraction, similarity, candidate search, cross-modal image matching, ranked preview, persisted pairs, full test coverage) now runs always, with `scoreFeed` preferring ML when `ML_SERVICE_URL` is reachable and falling back to the engine on any `/score` failure. 65/65 tests, typecheck and lint clean, `check:match` 4/4, live feed badges verified with ML up and down. Committed `76f4f7f` and deployed to production `https://campus-lost-found-olive.vercel.app`. Git auto-deploy now connected, so pushes to `master` deploy themselves. |
| 2026-10-11 | Phase 10 (deferred polish) closed. The actions already redirected with an outcome the pages never read: `resolvePost` to `/posts/[id]?resolved=1` and `fail()` to `/posts?error=not-found`. The post detail page now reads `?resolved=1` and shows a green "Marked as resolved. It is now in the archive." confirmation; the feed reads `?error=not-found` and shows "That post no longer exists, so there was nothing to change." Verified over HTTP with no session (both banners render); `typecheck` and `lint` clean. |
| 2026-10-11 | ML verification hardening (plan phases 15–16). Added `scripts/check-match.mjs` and the `check:match` npm script: with the service up it runs 4 checks (health, `/score` response shape, the real earbud pair ≥ 40%, an unrelated item < 40%); with `ML_SERVICE_URL` unset it skips and exits 0. Added `ml-service/tests/` — 23 standard-library `unittest` tests covering metadata-pipeline parity plus a frozen golden value, the 90/10 ensemble and decision thresholds, bad-input reporting, the image URL allowlist, the 10 MB streaming cap and redirect refusal against a throwaway local `http.server`, and `/health` loading no model, with a regression pin that drops to 0.15% if the `features.py` fix is reverted. `http_smoke.py` now also covers `/predict`. Green: `check:match` 4/4, `python -m unittest discover` 23/23, `http_smoke.py`, `typecheck`, `lint`. |
| 2026-10-11 | ML matching enabled and calibrated. The optional Python `ml-service` (FastAPI + scikit-learn metadata model + DINOv2) is now wired into the app: `.env.local` gains `ML_SERVICE_URL=http://localhost:8001`, `MATCH_PCT_THRESHOLD=40`, `ML_SERVICE_TIMEOUT_MS=15000`. The prototype extractor in `services/features.py` fired only on same-day near-duplicates, so it was fixed — model-token extraction, title stopwords, a two-week time decay, and overlap-coefficient title/location similarity — moving a real earbud pair from 13.4% to 66.7% while unrelated pairs stayed ≤1.1%. A "Potential match · N%" badge renders on feed cards and now on the post detail page. `ml-service/README.md` corrected to the real environment names and given deployment and ops notes (DINOv2 cache, `/health` probe, `--workers 1`, ~1.5–2 GB RSS); `architecture.md` gains section 12. Remaining ML work: a `check:match` script and Python `unittest` coverage. |
| 2026-10-09 | Messaging UX round closed. **Bubbles:** thread messages use `self-start`/`self-end` on a full-width flex column instead of `ml-auto`/`mr-auto`, so incoming is always left and outgoing always right (WhatsApp-style), independent of Tailwind utility extraction. **Unread:** the navbar badge is one shared poller (`src/lib/unread.ts`), so the desktop and mobile copies no longer double-poll; opening or switching a thread bumps the poller immediately (`UnreadSync`), clearing the count the moment the chat is read; the count also shows in the tab title, the badge pulses on increase, and it refetches on tab focus/visibility. **Dark mode:** form controls (`inputClass`, `fieldClass`) now set `bg-surface text-neutral-900`, and a global `select option` rule themes the native dropdown popup, fixing white-on-white category/location lists. Gates: typecheck, lint, `check:posts` 32/32, `check:unread` green, production build green. |
| 2026-10-09 | Messaging bug-fix round (plan Phase 9) closed. **Suite pattern fixed first:** the root `loading.tsx` was flushing the streaming shell before any page ran, so mid-stream `redirect()`/`notFound()` kept the HTTP status at 200 — `/messages/<id>` never returned a real 307 and `/posts/<bogus>` returned 200 instead of 404. The skeleton moved to a `(feed)` route group, scoping it to `/` and restoring real statuses; `check:posts` then reached 31/31. **Threads:** the multikey `{ post, participants }` unique index collided every second seeker of a post (500, then `?c=undefined` → 404). It is replaced by a scalar `pairKey` (`postId:sortedIds`) set by a pre-validate hook with a unique `pairKey_1` index; `conversations.ts` looks up by `pairKey`, catches duplicate keys on `code === 11000` (the `instanceof mongoose.Error` test never matched the raw driver error), guards the null fallback, and refuses deleted posts. `scripts/migrate-pairkey.mjs` backfilled 2 rows and `syncIndexes()` dropped `post_1_participants_1`. **Inbox:** `ChatThread` remounts on a thread or message-count change (fresh send no longer waits for the poll), re-checks `stopped` after the fetch, and scrolls to a bottom sentinel on growth; the inbox marks read with a timestamp captured before the query so a concurrent message is not silently cleared; a suspended session redirects to `/login` instead of 500ing. `check:posts` 32/32 (new second-seeker check), `check:unread` green, typecheck and lint clean. |
| 2026-10-08 | Phase 7 code complete: `src/lib/upload.ts` (5 MB cap, magic bytes, sharp decode, WebP q80 at 1600 px, EXIF baked, UUID names), `createPost` photo support, file input on the form, card and detail rendering, `bodySizeLimit` raised to 8 MB, `sharp` declared in `package.json`. Compression moved out of deliberately-deferred in `architecture.md`. `check:upload` passes 5 checks; typecheck, lint, build green. |
| 2026-10-08 | Phase 7 closed. Whitelist reopened (`0.0.0.0/0`, owner) and `check:photos` passes 8/8 over HTTP: compression verified on disk, refusals leave no trace, cleanup restores seed state. Two harness fixes: `sharp` is now fed bytes rather than a live path (Windows handle lock made deletion fail silently), and deletion failures abort the run instead of being swallowed. A stale dev server surviving `taskkill` was the source of the 500s, not the code. `check:upload` 5/5, `check:posts` 31/31. |
| 2026-10-05 | Repository initialised. Requirements confirmed, decisions locked, `architecture.md`, `plan.md`, and `status.md` written. |
| 2026-10-05 | Scaffold created. Next.js 16.3.8 discovered, replacing the assumed 15; `middleware` renamed to `proxy`, cache invalidation dropped in favour of per-request rendering, and the plan updated accordingly. |
| 2026-10-05 | Phase 0 code complete: models, database layer, constants, seed script, environment template. Build, typecheck, and lint verified. Seed execution outstanding pending `MONGODB_URI`. |
| 2026-10-05 | Ampersand in the project path found to break all npm scripts on Windows. Folder rename blocked by the agent process holding the directory as its cwd; worked around by rewriting every script in `package.json` to invoke its binary through `node`. |
| 2026-10-05 | Admin account creation extended to cover both a single-account form and CSV bulk import. |
| 2026-10-05 | Phase 0 closed. `.env.local` configured, seed verified idempotent against Atlas. Phase 1 started. |
| 2026-10-05 | Phase 1 closed. Session staleness bug found by the runnable check and fixed by flooring both sides to whole seconds. Models switched to a default mongoose import for CommonJS interoperability. All checks, typecheck, lint, build, and a live HTTP pass are green. |
| 2026-10-05 | Phase 2 started. Feed at `/` with `type`, `category`, `location`, and text search; `/posts/new`; `/posts/[id]`; `PostCard`, `PostList`, and `PostFilters`. |
| 2026-10-05 | Mongoose buffer timeout on every data route found during live verification. `await connection()` does not open the socket. Added `src/lib/ready.ts` to await both. |
| 2026-10-05 | Mongoose 9 has no `FilterQuery`; switched to `QueryFilter` and narrowed filter values against the constants. |
| 2026-10-05 | Phase 2 closed. `scripts/check-posts.mjs` drives the real server over HTTP: 7 checks pass, filter counts match Atlas exactly, and text search returns the right posts. Duplicate phase 2 row removed from the summary table. |
| 2026-10-05 | Phase 3 started. `resolvePost` and `deletePost` with the owner and status checks inside the update filter, `/archive`, `/?mine=1`, and owner-only controls on the detail page. |
| 2026-10-05 | Owner controls rendered on resolved posts, where both buttons were already dead. Now gated on the post being open as well as owned. Found by the check script. |
| 2026-10-05 | Phase 3 closed. 13 checks pass. Resolved leaves the feed for the archive, deleted leaves both, non-owners are refused with a stated reason and no visible control, and my posts lists exactly the account's own posts. Database returned to the seeded 13 posts and 8 users with nothing left behind. |
| 2026-10-05 | Phase 4 started. `startConversation` and `sendMessage`, `/messages` inbox, `/messages/[id]` thread, `ChatThread` polling component, and `GET /api/conversations/[id]/messages`. |
| 2026-10-05 | Participants are sorted by id before insert, because the unique index is on the array and unsorted order would miss it. Duplicate-key errors from a double click fall back to re-reading the winning thread. |
| 2026-10-05 | Test harness fixed: the detail page now has three forms posting a `postId`, so owner controls are matched on button label instead, and two checks were repointed at the post they meant to act on. |
| 2026-10-05 | Phase 4 closed. 21 checks pass. Delivery confirmed both ways inside one poll, a third account refused on page and route, and a withdrawn post keeps its thread readable. Database returned to 13 posts, 8 users, 0 conversations. |
| 2026-10-05 | Phase 5 started. `/forgot-password`, `/reset-password?token=`, `requestPasswordReset` and `resetPassword` in `src/lib/actions/password.ts`, `src/lib/mail.ts`, and `npm run check:mail`. |
| 2026-10-05 | Brevo credentials confirmed against the live provider: the SMTP handshake succeeds, so the login and SMTP key are correct. |
| 2026-10-05 | The plan's rate limit could not work: counting recent tokens while also deleting them holds the count at one. Checked, then fixed by leaving older tokens for the TTL index to clear. `architecture.md` and `status.md` corrected. |
| 2026-10-06 | Phase 6 closed. 19 checks pass. Create and CSV import both yield accounts that sign in immediately, duplicate email refused, bad rows skipped and reported, suspension takes effect on the very next request with no session left alive, reactivation restores access, promote and demote work, and an admin can neither demote nor suspend themselves. Database returned to 9 users, 13 posts, 0 conversations, 0 reset tokens. Two real bugs fixed on the way: the seed wrote users without `createdAt`, which crashed the admin table, and `currentUser` treated a suspended session as still valid. |
| 2026-10-05 | Phase 5 closed. 31 checks pass. The reset sets a working password, the old one stops working, a link cannot be spent twice or after expiry, a session held before the reset is refused, and the request form answers identically for any address. `README.md` rewritten with real setup and the DKIM and DMARC steps. Phase 6 next. |
| 2026-10-05 | Same-second session invalidation bug found and fixed. `isTokenStale` compares whole seconds, so a cookie minted in the same second as a reset survived it, which is exactly the cookie the reset exists to kill. The change stamp is now rounded up to the next second boundary; registration keeps `Date.now()`, so the phase 1 bug does not return. |
| 2026-10-05 | Real mail delivered end to end to a live inbox. A registered account received a working reset link. `MAIL_FROM` moved to the Brevo account address after Brevo was seen rewriting `noreply@example.edu` to it. Owner accepted a personal Gmail address as the sending domain; no longer a blocker. |
| 2026-10-05 | Live reset completed and verified: password changed, temporary password refused, token spent, `passwordChangedAt` on a second boundary. The test account `hillclicks@gmail.com` is kept as the owner's own login. |
