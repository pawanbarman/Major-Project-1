# Campus Lost & Found — Architecture

## 1. Overview

A lost-and-found platform for a college campus. Students and staff post items they have lost or found, browse a shared feed, and open private chats to coordinate a return.

Goals:

- Anyone on campus can post and answer within a minute.
- Every account is recoverable by email, so nobody is permanently locked out.
- An administrator can create accounts, suspend abuse, and moderate the user base.
- Resolved posts move to a historical archive; deleted posts leave the listings but keep their chat history readable.

Out of scope: real-time delivery, unread badges, read receipts, email notifications, reporting/flagging, internationalisation. See section 10.

## 2. Stack

| Layer | Choice | Reason |
|---|---|---|
| Framework | Next.js 16 (App Router), React 19 | Server Components read directly from the database. Scaffold installed 16.3.8 |
| Runtime | Node.js (`next start`) | Required for writable `public/uploads` |
| Database | MongoDB Atlas + Mongoose | |
| Mutations | Server Actions | No REST boilerplate, no fetch wrappers |
| Password hashing | `bcryptjs` | Pure JS, no native build step |
| Image compression | `sharp` (also used by Next for image optimization) | Magic-byte-typed uploads re-encoded to WebP, capped at 1600 px |
| Session | `jose` signed JWT in an httpOnly cookie | Web Crypto, works in Edge middleware |
| Email | `nodemailer` over the Brevo SMTP relay | |
| ML matching | Optional separate Python service (FastAPI + scikit-learn + DINOv2) | Content-similarity evidence over HTTP; when absent, the TypeScript rule engine in `src/matching/` scores instead |
| Styling | Tailwind CSS | |

Deployment target is a Node server or container (Docker, Railway with a volume, a VPS). Not Vercel serverless — see section 9.

## 3. Layering rule

- **Reads** happen in React Server Components, which query Mongoose directly. No fetch to our own API.
- **Writes** happen in Server Actions, each re-verifying the session and account status on the server.
- **Exactly one API route exists**: `GET /api/conversations/[id]/messages`. Client components need to poll, and a server action cannot be called on an interval.

Middleware guards routes for user experience only. Every server action and the polling route re-check authorisation independently, because proxy code is not a security boundary.

### Rendering and caching

Next.js 16 specifics that shape this design:

- Route Handlers are **not cached by default**, so the polling route needs no cache configuration.
- There is no `revalidatePath` or `revalidateTag` call anywhere in the application. Every page that reads the database calls `await connection()` from `next/server`, which renders it per request. Content is therefore never stale, and there is no cache-invalidation logic to get wrong. After a mutation the action calls `redirect()`, and the destination page re-queries.
- `cookies()`, `params`, and `searchParams` are asynchronous with no synchronous fallback.
- `src/middleware.ts` is now `src/proxy.ts` exporting a function named `proxy`. It runs on the Node.js runtime.

## 4. Data model

Four collections. Messages are embedded in their conversation rather than stored separately: a campus thread will never approach the 16 MB document limit, and it reduces "load a thread" to a single query.

### User

```
name          String, required
email         String, unique, required, lowercased
passwordHash  String, required
role          'student' | 'staff' | 'admin', default 'student'
department    String, optional
studentId     String, optional
source        'admin' | 'self', default 'self'
status        'active' | 'suspended', default 'active'
passwordChangedAt  Date, default now
createdAt     Date
```

`source` records who created the account. Accounts created by an administrator (`source: 'admin'`) may have no known password; those users go through the forgot-password flow. There is no ERP integration — accounts are entered by hand or by a future bulk import.

### Post

```
type              'lost' | 'found'
title             String, required, max 120
description       String, required, max 2000
category          enum from src/constants.ts
location          enum from src/constants.ts (fixed campus locations)
dateLostOrFound   Date, required
photoUrl          String, optional. Set only when a photo was supplied; the
                 stored file is a compressed WebP (see section 9)
status            'open' | 'resolved' | 'deleted', default 'open'
poster            ref User, required
resolvedAt        Date, optional
deletedAt         Date, optional
createdAt         Date
```

Indexes:

- `{ status: 1, type: 1, createdAt: -1 }` — the feed.
- text index on `{ title, description }` — search via `?q=`.

A delete is soft: `status` becomes `'deleted'` and `deletedAt` is set. The row disappears from every listing, but conversations that reference it render a "this post was deleted" placeholder instead of a 404. A hard delete would break threads that already exist.

### Conversation

```
post           ref Post, required
participants   [ref User], exactly 2
messages       [{ sender: ref User, body: String, createdAt: Date }]
lastMessageAt  Date
pairKey        String, required — unique key, set from the pair
```

Unique index on `{ pairKey: 1 }`, where `pairKey` is the scalar `${postId}:${sorted participant ids}` set by a `pre('validate')` hook. Two users on the same post always resolve to the same thread, and a second, different seeker on that post gets their own thread. The earlier `{ post, participants }` index was multikey over the `participants` array, so every conversation produced a `(post, owner)` key and the second seeker collided (and was rejected). A non-poster cannot start a thread with another non-poster; the target of a new conversation is always the post's owner. A deleted post cannot start a new thread at all.

### PasswordResetToken

```
user       ref User, required
tokenHash  String, required   sha256 hex of the raw token
expiresAt  Date, required
createdAt  Date
```

Indexes: `{ user: 1 }` and a TTL index on `{ expiresAt: 1 }` with `expireAfterSeconds: 0`, so MongoDB deletes expired rows and no cleanup job is needed.

The raw token exists only inside the emailed URL. A database dump therefore yields nothing usable.

## 5. Authentication and session

- Passwords are hashed with bcrypt at cost 10 on registration, admin account creation, and password reset.
- On login, a JWT containing `{ sub, role, iat }` is signed with `JWT_SECRET` and stored in an httpOnly, sameSite=lax, secure cookie with a 7-day expiry.
- `src/proxy.ts` verifies the cookie for `/posts/new`, `/messages`, `/my-posts`, and `/admin`, redirecting unauthenticated visitors to `/login`.
- `assertActive(user)` runs on every mutation and on the polling route. It rejects suspended accounts and rejects tokens issued before `user.passwordChangedAt`. That single comparison invalidates every existing session on every device the moment a password is reset — no session table required.
- Passwords and hashes never cross the server/client boundary. Server Components project an explicit safe subset of user fields.

## 6. Routes

```
/                             Feed of open posts. Filters via ?type= &category= &q=
/posts/new                    Create a lost or found post
/posts/[id]                   Detail, poster card, "Message poster" action
/archive                      Resolved posts. Reuses the feed component
/messages                     Conversation list
/messages/[id]                Thread. Polls every 4 seconds while the tab is visible
/login  /register
/forgot-password              Request a reset link by email
/reset-password?token=        Set a new password from the emailed link
/admin                        User list; create, suspend, promote

GET /api/conversations/[id]/messages    Polling. Participant-only
```

Categories and campus locations are constant arrays in `src/constants.ts`, shared by the post form, the filter bar, and the seed script. Locations are a fixed enum rather than free text so the feed can be filtered by building.

## 7. Email via Brevo

| Setting | Value |
|---|---|
| Host | `smtp-relay.brevo.com` |
| Port | 587, `secure: false` (nodemailer performs STARTTLS) |
| Alternative port | 465 with `secure: true`, if 587 is blocked by the network |
| Username | Brevo SMTP login: the account email, or `[ID]@smtp-brevo.com`, as shown on Settings → SMTP & API |
| Password | Brevo SMTP key |

Two failure modes to avoid:

1. **The SMTP key is not the API key.** Passing the v3 REST API key as the SMTP password fails with `535 Authentication failed`. They are separate secrets. Do not also place the relay hostname in the username field.
2. **An unauthenticated sending domain is silently rewritten.** If the domain is not DKIM-authenticated, Brevo replaces the From domain with `@brevosend.com`. Students would receive a password-reset mail from a non-campus domain asking for their campus credentials, which reads as phishing and would be ignored. Before the platform is used by anyone, authenticate the domain (Brevo → Senders & IP → Domains → Authenticate, which supplies the Brevo-code and DKIM TXT records to publish) and add a DMARC record containing a `rua` tag. DKIM alone satisfies DMARC on Brevo's shared IP; SPF is managed by Brevo. Microsoft enforced equivalent requirements in May 2025, and student inboxes are predominantly Gmail and Outlook.

Email bodies are plain text. There is no HTML template and therefore no injection surface.

### Forgot-password flow

**Request.** Rate limit by counting the user's existing tokens created within the last hour and refusing past three; the token collection is already available, so no extra store or dependency. Older tokens are left in place, because deleting them would hold the count at one and the limit could never trigger; the TTL index clears them instead, and each token is single use, so an older emailed link only ever spends its own request. Find the user, insert a fresh token, send the mail, and on send failure delete that token and log the error.

The response is one fixed string whether or not the address exists: *"If an account exists for that address, a reset link is on its way."* The reply never branches on whether a user was found. Suspended accounts receive the same string and no mail.

**Reset.** The page is public and excluded from middleware. Validating the token means hashing it, finding an unexpired record, enforcing a minimum password length of 10 characters and requiring the new password to differ from the current one, then rehashing, setting `passwordChangedAt`, and deleting the token.

## 8. Source tree

```
src/
  app/                    the routes above
  components/             PostCard, PostList, PostForm, ChatThread
  lib/
    db.ts                 Mongoose connection singleton
    auth.ts               bcrypt helpers, sign/verify session
    session.ts            currentUser, assertActive
    mail.ts               Brevo transporter and sendPasswordResetEmail
    actions/              auth.ts, posts.ts, chat.ts, admin.ts
  models/                 User, Post, Conversation, PasswordResetToken
  constants.ts            categories, campus locations
scripts/
  seed.mjs                admin account, sample users, sample posts
  smoke.mjs               assert-based end-to-end check
proxy.ts                  route protection
```

## 9. Constraints and risks

- **`public/uploads` requires a writable filesystem.** It works with `next start` on a VPS, Docker, or any host with a persistent volume. It breaks on Vercel serverless, where the filesystem is read-only. If that target ever becomes necessary, the change is confined to one storage module.
- **Photo validation and compression happen at the trust boundary, in one helper** (`src/lib/upload.ts`). The upload is capped at 5 MB, the type is decided by magic bytes rather than the client-declared MIME type or filename, and the bytes must decode in `sharp`. Everything is re-encoded to WebP at quality 80, downscaled to at most 1600 px on the long edge with EXIF orientation baked in, and stored under a generated UUID filename, so a user-supplied name can never reach the filesystem. The original file is discarded. `experimental.serverActions.bodySizeLimit` is raised to 8 MB in `next.config.ts` so an oversized photo gets the action's friendly message instead of a framework body-limit error.
- **Search uses a MongoDB text index.** Adequate for campus scale. Swap for Atlas Search if result ranking ever matters.
- **SMTP credentials live in environment variables only**, never in the repository.
- **Brevo domain authentication is a launch blocker**, not an optimisation. See section 7.

## 10. Deliberately deferred

None of the following change the schema above, except unread state, which is one `lastReadAt` value per participant.

- Unread badges and read receipts
- Email notifications for new posts and new messages
- Real-time delivery via WebSockets
- Reporting or flagging a post or user
- Thumbnails as separate files (the single compressed WebP serves both the card and the detail page)
- Post editing (only resolve and delete were specified)
- Email verification on registration
- Session and device management
- CAPTCHA or wider rate limiting

## 11. Administrator account creation

Two paths, both supported:

- **Single-account form.** Name, email, role, and an optional temporary password. A blank password generates 32 random bytes and the user recovers their password by email; a supplied password is handed over in person. Either way every account can reset by email, so there is one uniform recovery path and no shared default password in circulation.
- **CSV bulk import.** Upload a file with the header `email,name,role,department,studentId,tempPassword`. The `email` and `name` columns are required, the rest are optional and default to empty, student, and no password. Rows are validated before anything is written, then upserted by email so a re-import updates rather than duplicates. A row that fails validation is skipped and reported alongside the rows that succeeded, so two typos in a roster do not block the rest. A downloadable template and a per-row report are shown afterwards.

The import deliberately leaves `status` out of the update set. A roster is a list of who exists, not a statement about their access, so re-importing it must not quietly reactivate an account an administrator suspended.

Both paths re-check the session and role inside the server action. `src/proxy.ts` also gates `/admin` by role, but the proxy is routing protection, not authorization: the action is the thing that has to refuse a student who replays a valid action id.

## 12. ML matching (optional)

A separate Python service (`ml-service/`) adds **content similarity** as extra evidence when someone views a lost or found post. It is entirely optional: with `ML_SERVICE_URL` unset, or the service unreachable, posting, browsing, resolving, and chatting are unaffected. Every outcome is advisory.

- **Scoring.** The app POSTs the viewer's own open posts as `query` and the visible feed as `candidates` to `/score`, which returns a percentage per candidate. Photos are embedded once at creation, through `/embed`, so browsing never runs the image model.
- **Rule-engine fallback.** When `ML_SERVICE_URL` is unset or the service fails, `scoreFeed` falls back to a deterministic, metadata-first TypeScript matcher in `src/matching/`, so badges survive an ML outage. Image evidence is optional there and excluded when unavailable. See `src/matching/README.md`.
- **Configuration.** `ML_SERVICE_URL` (unset = disabled), `ML_SERVICE_TIMEOUT_MS` (default 15000), and `MATCH_PCT_THRESHOLD` (default 40) are read once at process start from the app environment, so a change needs a `next dev` restart. The service is a separate process; only it needs restarting when its own code changes.
- **Rendering.** A candidate at or above the threshold gets a "Potential match" badge on the feed card and the post detail page. A missing score is rendered as **no badge**, never as an error — the user never sees the service fail.
- **Caps.** The app enforces them before calling: at most 5 of the viewer's own posts and 100 feed candidates per request.
- **Trust boundary.** The service is internal and unauthenticated. Keep it off the public network. `ml-service/README.md` covers deployment, the image-fetch allowlist, and the DINOv2 cache.