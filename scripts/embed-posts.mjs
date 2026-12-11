// Idempotent match backfill: compute 768-d embeddings for posts that were
// created before embedding-on-create shipped, and store them.
//
// Uses the same /embed endpoint as createPost. Unembedded posts with a stored
// photo are picked up; every other post is skipped. A failed embed leaves the
// post untouched, so re-running the script resumes where it stopped.
//
// Design: models are queried with the raw Mongoose driver exactly like the
// other scripts/check-*.mjs probes — no App Router, no HTTP round-trip to our
// own /api/photo route. Photos are read straight out of Mongo.

import mongoose from "mongoose";

const uri = process.env.MONGODB_URI;
const mlUrl = (process.env.ML_SERVICE_URL ?? "").replace(/\/+$/, "");
const TIMEOUT_MS = Number(process.env.ML_SERVICE_TIMEOUT_MS ?? 15_000);

if (!uri) {
  console.error("MONGODB_URI is not set. Copy .env.example to .env.local.");
  process.exit(1);
}
if (!mlUrl) {
  console.error("ML_SERVICE_URL is not set. Add it to .env.local to run the backfill.");
  process.exit(1);
}

await mongoose.connect(uri);
const posts = mongoose.connection.db.collection("posts");
const photos = mongoose.connection.db.collection("photos");

const embedOne = async (b64) => {
  const res = await fetch(`${mlUrl}/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_b64: b64 }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`ML service returned ${res.status}`);
  const body = await res.json();
  if (!Array.isArray(body.embedding) || body.embedding.length !== 768) {
    throw new Error("unexpected embedding shape from ML service");
  }
  return body.embedding;
};

const photoIdFromUrl = (url) => {
  const match = /\/api\/photo\/([0-9a-f]{24})/.exec(url ?? "");
  return match ? match[1] : null;
};

const missing = await posts
  .find(
    { embedding: { $exists: false }, photoUrl: { $exists: true, $ne: null } },
    { projection: { _id: 1, photoUrl: 1 } },
  )
  .toArray();

let embedded = 0;
let skipped = 0;
let failed = 0;

for (const post of missing) {
  const photoId = photoIdFromUrl(post.photoUrl);
  if (!photoId || !mongoose.isValidObjectId(photoId)) {
    skipped++; // post has a photoUrl but not one of ours; leave it alone
    continue;
  }

  const photo = await photos.findOne({ _id: new mongoose.Types.ObjectId(photoId) });
  if (!photo?.data) {
    skipped++;
    continue;
  }

  try {
    const embedding = await embedOne(photo.data.toString("base64"));
    await posts.updateOne({ _id: post._id }, { $set: { embedding } });
    embedded++;
  } catch (err) {
    console.error(`failed ${post._id}: ${err.message}`);
    failed++;
  }

  if (embedded % 10 === 0) {
    console.log(`embedded ${embedded}/${missing.length}...`);
  }
}

console.log(
  `done: ${embedded} embedded, ${skipped} skipped (no own photo), ${failed} failed`,
);
if (failed > 0) process.exitCode = 1;
await mongoose.disconnect();