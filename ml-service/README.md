# Lost & Found ML Service

Optional Python service that adds **content similarity** as extra evidence to
Lost & Found matching. It scores a lost/found pair from metadata (title,
description, category, location, date) and, when both sides have a photo, from
a DINOv2 image embedding. It is a separate process from the Next.js app and can
be omitted entirely — see "Degraded mode" below.

## What it does

The app calls the service over HTTP. Nothing else talks to it.

```
Next.js app  ──POST /score──▶  FastAPI  ──▶  services/features.py (11 metadata features)
                                                 │
                                                 ▼
                                          LogisticRegression  ──▶  metadata_probability
                                                                          │
                                          DINOv2 (facebook/dinov2-base) ──┴─▶  final_score
                                                                          │
Next.js app  ◀──────────────────────── JSON ─────────────────────────────┘
```

Four endpoints:

| Method | Path | Caller | Purpose |
|--------|------|--------|---------|
| `GET` | `/health` | the app / orchestration | Liveness. Touches no model. |
| `POST` | `/score` | the app, while browsing | Raw-field scoring of one `query` against many `candidates`. |
| `POST` | `/embed` | the app, at post creation | DINOv2 vector for one image, stored so browsing never runs the image model. |
| `POST` | `/predict` | standalone / CLI | Single-pair scoring from precomputed features. |

The app reads `final_score` from `/score`, renders it as a percentage, and
flags a card or a post when it is at or above `MATCH_PCT_THRESHOLD`
(default 40). `/score` is the only endpoint the running app needs.

Two models, loaded once and cached in process memory:

| Model | Source | Size | Needed for |
|--------|--------|------|------------|
| scikit-learn `LogisticRegression` pipeline | `model/metadata_matcher.joblib` (tracked, 2 KB) | tiny | every request |
| DINOv2 `facebook/dinov2-base` | Hugging Face hub, **runtime download** | ~350 MB | `/embed`, and `/predict` or `/score` carrying remote image URLs |

## Requirements

- Python 3.10+ (developed on 3.13)
- `pip install -r requirements.txt` — `torch` is the heavy one; the CPU wheel is
  several hundred MB. Pin it in your deploy image rather than resolving latest.
- `model/metadata.json` and `model/metadata_matcher.joblib` must be present
  (they are tracked in Git)

### DINOv2 availability

`facebook/dinov2-base` is pulled from the Hugging Face hub on **first image
request**, not at install time, into the standard HF cache:

| Platform | Default cache location | Override |
|----------|------------------------|----------|
| Linux / production | `~/.cache/huggingface` | `HF_HOME` |
| Windows | `%USERPROFILE%\.cache\huggingface` | `HF_HOME` |

Implications for deployment:

- **Pre-warm the cache.** Start the service and issue one request with two image
  URLs before routing traffic to it, otherwise the first real request pays a
  multi-second model download. The service does this automatically at startup
  (best effort, non-fatal), but that warmup will itself block on the download.
- **Bake it into the image.** For immutable deploys, `pip install` at build time
  followed by a one-off download in the same build step gives a hermetic image
  with no runtime hub dependency.
- **Air-gapped or offline:** set `HF_HUB_OFFLINE=1`. The service will still boot;
  if DINOv2 is absent it logs a warning, serves `/health`, answers
  metadata-only requests, and retries the load on first image use.
- The download is **not** committed to this repo, and `.gitignore` blocks
  `*.safetensors` / `*.pt` / `*.pth` / `.huggingface/` from being added by
  accident.

## Running

```bash
cd ml-service
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8001
```

| Flag | Prototype value | Notes |
|------|-----------------|-------|
| host | `0.0.0.0` | must bind `0.0.0.0`, not `127.0.0.1`, if the app runs in another container |
| port | `8001` | any free port; must match `ML_SERVICE_URL` on the app side |
| workers | 1 (default) | **do not use `--workers N > 1` casually** — each worker process loads its own DINOv2 copy (~350 MB × N). Scale with replicas, not workers. |
| reload | off in production | reload re-forks and re-downloads |

Then point the app at it, in the repository root `.env.local`:

```bash
ML_SERVICE_URL=http://localhost:8001     # unset = matching disabled
ML_SERVICE_TIMEOUT_MS=15000              # optional, default 15000
MATCH_PCT_THRESHOLD=40                   # optional, default 40
```

`ML_SERVICE_URL` is read once at process start, so restart `next dev` after
changing it. The root `.env.example` lists the same keys.

## Endpoints

| Method | Path | Body | Purpose |
|--------|------|------|---------|
| `GET` | `/health` | — | Liveness. Touches no model — returns even with DINOv2 missing. |
| `POST` | `/score` | `{"query": {...}, "candidates": [...]}` | `{"results": [{id, metadata_probability, image_similarity, final_score, decision}]}`. Raw-item scoring for browsing: `services/features.py` builds the 11 features from each item's fields, and stored embeddings are used only when both sides have one. No DINOv2 runs. |
| `POST` | `/embed` | `{"image_b64": "..."}` | `{"embedding": [768...]}`. DINOv2 vector for one image (bytes, not a URL — no Cloudinary allowlist involved). |
| `POST` | `/predict` | `{"metadata_features": {...}, "image_a": "<url>", "image_b": "<url>"}` | Single pair. Both images optional; without both the score is metadata-only. |

Cost caps on `/score`, enforced by the app before it calls:

- `MAX_REFERENCE_POSTS = 5` — at most five of the viewer's own open posts are
  used as references.
- `MAX_CANDIDATES = 100` — at most 100 feed items are scored per request.

## Image retrieval rules

The loader is deliberately narrow, because an image URL is attacker-controlled
data arriving from a user report:

- only `https://` is accepted;
- only Cloudinary delivery hosts (`res.cloudinary.com`) — `http://`,
  `file://`, `data:`, and lookalikes such as `res.cloudinary.com.evil.test` or
  `res.cloudinary.com@evil.test` are all rejected;
- redirects are refused, so an allowed host cannot bounce the fetch elsewhere;
- responses are capped at 10 MB, enforced by a streaming counter as well as
  `Content-Length`, and the declared length is not trusted;
- errors are generic — the host, path, status and stack trace never reach the
  client.

Local filesystem paths, `Path` objects, raw bytes and `PIL.Image` are still
accepted for offline/CLI use; the allowlist applies only to string URLs.

## Degraded mode

The service is **optional**. The app treats every ML outcome as advisory:

| Condition | Result |
|-----------|--------|
| `ML_SERVICE_URL` unset | no HTTP request at all |
| Service down / unreachable | no score (`matchPct = null`) |
| Request exceeds `ML_SERVICE_TIMEOUT_MS` | no score for that batch |
| Source or candidate has no photo | metadata-only score (image term absent, not zero) |

A missing score means "no evidence", which the app renders as **no badge**. It
never blocks posting, browsing, resolving, or chatting.

## Production checklist

- [ ] DINOv2 cache pre-warmed in the image, or egress to the HF hub allowed
- [ ] `ML_SERVICE_URL` set on the app side, no trailing slash
- [ ] Service reachable from the app, and **not** public — it has no auth;
      treat it as an internal service on a private network
- [ ] `/health` used as the readiness/liveness probe
- [ ] Memory sized for torch + one DINOv2 copy (budget ~1.5–2 GB RSS)
- [ ] `--workers 1`, scale via replicas
- [ ] Log level `warning` or higher; `info` prints a Hugging Face progress bar
