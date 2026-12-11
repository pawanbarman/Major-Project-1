# Campus Lost and Found

A lost-and-found service for a campus. Students and staff post items they have
found or lost, filter the open list, and contact each other through private
message threads. Administrators register accounts, import rosters, and moderate
posts.

MongoDB for storage, Brevo for transactional email, and authentication with a
signed session cookie. No third-party auth service and no client-side state
library.

## Requirements

Node 24 or newer. A MongoDB database, which can be a free Atlas cluster. A
Brevo account for password-reset email.

## Setup

Copy `.env.example` to `.env.local` and fill in the values.

`MONGODB_URI` is the connection string from your database provider.

`JWT_SECRET` signs the session cookie. Generate one with
`openssl rand -base64 48`.

`NEXT_PUBLIC_APP_URL` is the public origin, used to build links inside emails.

`MAIL_MODE` is `log` while developing, which prints reset links to the terminal
instead of sending anything, or `smtp` to send for real.

`MAIL_FROM` is the From address for outgoing mail.

`BREVO_SMTP_LOGIN` is the login Brevo shows under Settings, SMTP & API, often
the `[ID]@smtp-brevo.com` form.

`BREVO_SMTP_KEY` is the SMTP key from the same page. It is not the v3 API key,
and the two are separate secrets. Using the API key as the SMTP password fails
with `535 Authentication failed`.

`.env.local` is gitignored. Do not commit it.

Then seed the database and start the server.

```bash
npm run seed
npm run dev
```

Open http://localhost:3000.

## Commands

`npm run dev` runs the development server. `npm run build` produces the
production build. `npm run start` serves it.

`npm run typecheck` runs TypeScript with no emit. `npm run lint` runs ESLint.

`npm run seed` loads the starter users, posts, and conversations, and is safe
to re-run.

`npm run check:auth`, `npm run check:posts`, `npm run check:admin`, and
`npm run check:mail` are the acceptance checks. The first three exercise the
running application over HTTP, so build and start the server first, then run
them in a second terminal. They clean up after themselves, and each one signs in
on its own so a single failure cannot cascade into the rest.
`npm run check:admin` needs the seeded admin account and creates only
`check-admin-*` users, which it deletes afterwards.
`check:mail` only talks to the SMTP server to confirm the credentials, and sends
nothing.

`npm run embed:posts` backfills image embeddings for posts that predate
embedding-on-create. Requires `ML_SERVICE_URL` set.

## ML match service (optional)

The "Potential match" badges on the feed come from a separate FastAPI service
in `ml-service/`, a prototype trained on lost/found pairs. It embeds item
photos (DINOv2) at post time and, when you browse the feed, scores the visible
cards against your own open posts — lost pairs with found and vice versa.

Every part of it is optional and degrades silently: without a running service
the app posts and browses exactly as before, just without badges.

Set up and run:

```bash
cd ml-service
py -m pip install -r requirements.txt
py -m uvicorn app:app --port 8001
```

The first embed downloads the DINOv2 weights from Hugging Face (a few hundred
MB, cached outside the repo). Then in `.env.local`:

```
ML_SERVICE_URL=http://localhost:8001
MATCH_PCT_THRESHOLD=40
```

`ML_SERVICE_TIMEOUT_MS` (default 15000) bounds each call. `MATCH_PCT_THRESHOLD`
is the percentage at which a card is flagged. `ml-service/self_test.py` and
`ml-service/http_smoke.py` are the service's own runnable checks.

## Email domain setup, optional but recommended

Password-reset mail is only as trustworthy as the address it comes from. Brevo
silently rewrites the From of any unauthenticated domain to the address it can
authenticate. This deployment therefore sends as `Campus Lost & Found
<r21002774@gmail.com>`, the Brevo account address. That works, and reset mail is
delivered, but a personal Gmail address asking a student for a new password is
a weak signal, so a mail client may treat it as suspicious.

To send from a campus domain instead, do this once. No code changes are needed;
only `MAIL_FROM`.

In Brevo, open Senders & IP, then Domains, and add the sending domain. Choose
the domain that matches `MAIL_FROM`.

Brevo shows a DKIM record and a DKIM verification TXT record. Publish both at
the registrar. The verification TXT record proves ownership, and the DKIM
record signs outgoing mail. Brevo tells you when it detects the records.

SPF is managed by Brevo for its shared relay, so it must not be added a second
time.

Then publish a DMARC record at `_dmarc.example.edu`, starting in monitoring
mode.

```dns
_dmarc.example.edu. TXT "v=DMARC1; p=none; rua=mailto:dmarc@example.edu; pct=100"
```

After reports arrive with no failures, tighten it to `p=quarantine` and then
`p=reject`.

Finally, add SPF, DKIM, and DMARC to the campus DMARC policy, or the campus
domain ignores the new records.

Confirm the change by sending one real reset mail and checking that the From
address is the campus one. A successful SMTP handshake does not prove the
domain is authenticated.

## Deployment

Photos are stored in `public/uploads` and MongoDB, so the deployment needs a
persistent writable filesystem. A read-only or ephemeral server filesystem will
lose uploaded images on restart or redeploy. Vercel's default filesystem does
not meet that requirement, so use a host with a persistent volume, or switch
photos to object storage before deploying there.

Before the first shared deployment, rotate any database password or API key
that has been pasted into a chat, a log, or a screenshot.# Major-Project-1
