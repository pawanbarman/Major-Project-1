import assert from "node:assert/strict";
import sharp from "sharp";

const base = process.env.BASE_URL ?? "http://localhost:3000";

if (!process.env.MONGODB_URI) {
  console.error("MONGODB_URI is not set. Run with: npm run check:photos");
  process.exit(1);
}

let cookie = "";

function decode(value) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function actionFields(html) {
  const fields = new Map();
  for (const match of html.matchAll(
    /<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?[^>]*>/g,
  )) {
    fields.set(decode(match[1]), decode(match[2] ?? ""));
  }
  return fields;
}

async function getPage(route, as = cookie) {
  const response = await fetch(`${base}${route}`, {
    headers: as ? { cookie: as } : {},
  });
  assert.equal(response.status, 200, `GET ${route} should render`);
  return response.text();
}

async function submit(route, html, values, as = cookie) {
  const body = new FormData();
  for (const [key, value] of actionFields(html)) body.append(key, value);
  for (const [key, value] of Object.entries(values)) {
    if (Array.isArray(value)) body.append(key, value[0], value[1]);
    else if (value !== undefined) body.append(key, value);
  }

  const response = await fetch(`${base}${route}`, {
    method: "POST",
    body,
    redirect: "manual",
    headers: as ? { cookie: as } : {},
  });

  for (const raw of response.headers.getSetCookie()) {
    const [pair] = raw.split(";");
    if (pair.startsWith("session=")) cookie = pair;
  }

  return response;
}

// A rejection re-renders the form with the error, so the body is needed.
async function submitText(route, html, values) {
  const response = await submit(route, html, values);
  return { status: response.status, location: response.headers.get("location"), text: await response.text() };
}

// Fixture generator: gradient plus noise, so the JPEG has real content that
// WebP can still squeeze. Dimensions are tuned until the size lands in range.
async function jpegFixture({ width, height, quality, noise }) {
  const data = Buffer.alloc(width * height * 3);
  for (let i = 0; i < width * height; i += 1) {
    const x = i % width;
    const grey = (x * 255) / width;
    const jitter = noise ? (Math.random() - 0.5) * 255 * noise : 0;
    const value = Math.max(0, Math.min(255, grey + jitter));
    data[i * 3] = value;
    data[i * 3 + 1] = value;
    data[i * 3 + 2] = value;
  }
  return sharp(data, { raw: { width, height, channels: 3 } })
    .jpeg({ quality })
    .toBuffer();
}

async function sizedJpeg(minBytes, maxBytes) {
  let width = 1600;
  let height = 1200;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const bytes = await jpegFixture({ width, height, quality: 92, noise: 0.45 });
    if (bytes.length >= minBytes && bytes.length <= maxBytes) return bytes;
    const target = bytes.length < minBytes ? minBytes * 1.1 : maxBytes * 0.95;
    const newPixels = (target * width * height) / bytes.length;
    width = Math.max(200, Math.round(Math.sqrt((newPixels * 4) / 3)));
    height = Math.max(150, Math.round(width * 0.75));
  }
  assert.fail(`could not size a fixture between ${minBytes} and ${maxBytes} bytes`);
}

const stamp = Date.now();
const email = `check-photos-${stamp}@example.edu`;
const password = "a-long-enough-password";

const mongoose = (await import("mongoose")).default;
const { db } = await import("../src/lib/db.ts");
await db();
const posts = mongoose.connection.db.collection("posts");
const users = mongoose.connection.db.collection("users");
const photos = mongoose.connection.db.collection("photos");

const TITLE = "Check photo: red umbrella";
const checks = [];
function check(name, fn) {
  checks.push([name, fn]);
}

let photoPostId = null;
let plainPostId = null;
let photoUrl = null;
let originalBytes = null;
const createdPhotoIds = [];

check("register and sign in", async () => {
  const registered = await submit("/register", await getPage("/register"), {
    name: "Photo Checker",
    email,
    password,
    role: "student",
  });
  assert.equal(registered.status, 303, "register should redirect");
  assert.ok(cookie, "a session cookie should be issued");
});

check("a valid photo rounds the whole trust boundary, not the file system", async () => {
  const before = await photos.countDocuments();
  originalBytes = await sizedJpeg(1_200_000, 4_800_000);
  assert.ok(originalBytes.length > 1_000_000, "the fixture must be over the 1 MB default body limit");

  const response = await submit("/posts/new", await getPage("/posts/new"), {
    type: "found",
    title: TITLE,
    description: "Left by the lecture hall doors.",
    category: "other",
    location: "Lecture Halls",
    dateLostOrFound: "2026-01-15",
    photo: [new Blob([originalBytes]), "photo.jpg"],
  });
  assert.equal(response.status, 303, `publish with a photo should redirect, got ${response.status}`);
  const match = (response.headers.get("location") ?? "").match(/^\/posts\/([a-f0-9]{24})$/);
  assert.ok(match, `expected a post URL, got ${response.headers.get("location")}`);
  photoPostId = match[1];
  assert.equal(await photos.countDocuments(), before + 1, "exactly one photo doc should be inserted");
});

check("the stored photo is a downscaled WebP in Mongo", async () => {
  const post = await posts.findOne({ _id: new mongoose.Types.ObjectId(photoPostId) });
  assert.ok(post, "post should exist in Mongo");
  assert.match(post.photoUrl ?? "", /^\/api\/photo\/[a-f0-9]{24}$/, "photoUrl should point at a Mongo photo");

  photoUrl = post.photoUrl;
  const photoId = photoUrl.replace("/api/photo/", "");
  createdPhotoIds.push(photoId);

  const stored = await photos.findOne({ _id: new mongoose.Types.ObjectId(photoId) });
  assert.ok(stored, "photo doc should exist in Mongo");
  assert.ok(stored.data?.buffer ?? stored.data, "photo doc should hold binary data");
  const data = Buffer.from(stored.data.buffer);
  assert.ok(data.length < originalBytes.length, `stored ${data.length}B should be smaller than the original ${originalBytes.length}B`);

  const meta = await sharp(data).metadata();
  assert.equal(meta.format, "webp");
  assert.ok(meta.width <= 1600 && meta.height <= 1600, `dimensions ${meta.width}x${meta.height} should be capped at 1600`);
});

check("the photo is served, on the card, and on the detail page", async () => {
  const served = await fetch(`${base}${photoUrl}`);
  assert.equal(served.status, 200, "the stored photo should be served");
  assert.ok((served.headers.get("content-type") ?? "").includes("image/webp"));
  served.body?.cancel();

  const detail = await getPage(`/posts/${photoPostId}`);
  assert.ok(detail.includes(`src="${photoUrl}"`), "the detail page should render the photo");

  const feed = await getPage(`/?q=${encodeURIComponent("red umbrella")}`);
  assert.ok(feed.includes(`src="${photoUrl}"`), "the feed card should render the photo");
});

check("an oversized photo is refused with a friendly message", async () => {
  const tooBig = await sizedJpeg(5_200_000, 7_600_000);

  const result = await submitText("/posts/new", await getPage("/posts/new"), {
    type: "found",
    title: "Check photo: too big",
    description: "Oversized.",
    category: "other",
    location: "Lecture Halls",
    dateLostOrFound: "2026-01-15",
    photo: [new Blob([tooBig]), "photo.jpg"],
  });
  assert.equal(result.status, 200, "the form should re-render, not crash");
  assert.ok(result.text.includes("larger than 5 MB"), "the size cap message should show");
  assert.equal(await posts.countDocuments({ title: "Check photo: too big" }), 0, "no post should be created");
});

check("a renamed executable is refused", async () => {
  const exe = Buffer.concat([Buffer.from([0x4d, 0x5a]), Buffer.alloc(1024, 7)]);

  const result = await submitText("/posts/new", await getPage("/posts/new"), {
    type: "found",
    title: "Check photo: not an image",
    description: "Disguised executable.",
    category: "other",
    location: "Lecture Halls",
    dateLostOrFound: "2026-01-15",
    photo: [new Blob([exe]), "photo.jpg"],
  });
  assert.ok(result.text.includes("must be JPEG, PNG, or WebP"), "the type message should show");
  assert.equal(await posts.countDocuments({ title: "Check photo: not an image" }), 0);
});

check("valid magic bytes with a corrupt body are refused", async () => {
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const corrupt = Buffer.concat([pngMagic, Buffer.alloc(2048, 9)]);

  const result = await submitText("/posts/new", await getPage("/posts/new"), {
    type: "found",
    title: "Check photo: corrupt",
    description: "Magic bytes with a broken body.",
    category: "other",
    location: "Lecture Halls",
    dateLostOrFound: "2026-01-15",
    photo: [new Blob([corrupt]), "photo.png"],
  });
  assert.ok(result.text.includes("could not be read as an image"), "the decode message should show");
  assert.equal(await posts.countDocuments({ title: "Check photo: corrupt" }), 0);
});

check("an empty file input counts as no photo", async () => {
  const response = await submit("/posts/new", await getPage("/posts/new"), {
    type: "found",
    title: "Check photo: no photo",
    description: "Created without a photo.",
    category: "other",
    location: "Lecture Halls",
    dateLostOrFound: "2026-01-15",
    photo: [new Blob([]), "photo.jpg"],
  });
  assert.equal(response.status, 303, "an empty photo should not block creation");
  const match = (response.headers.get("location") ?? "").match(/^\/posts\/([a-f0-9]{24})$/);
  assert.ok(match, "it should still create the post");
  plainPostId = match[1];

  const post = await posts.findOne({ _id: new mongoose.Types.ObjectId(plainPostId) });
  assert.ok(!post.photoUrl, "no photoUrl should be stored");

  const feed = await getPage("/?q=without");
  assert.ok(feed.includes("Check photo: no photo"), "the plain post should be listed");
  assert.ok(!feed.includes('src="/uploads/'), "the plain post should render no photo");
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

// Cleanup: photo docs first, then rows.
if (createdPhotoIds.length) {
  await photos.deleteMany({ _id: { $in: createdPhotoIds.map((id) => new mongoose.Types.ObjectId(id)) } });
}
await posts.deleteMany({ title: /^Check photo: / });
await users.deleteMany({ email });

console.log(failed === 0 ? `\nAll ${checks.length} checks passed.` : `\n${failed} check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);