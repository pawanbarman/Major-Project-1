// Exercises the compressPhoto trust boundary (sniffing, size cap,
// compression) directly, so it is testable without a server or a database.
// Run with: npm run check:upload
import assert from "node:assert/strict";
import sharp from "sharp";
import { compressPhoto } from "../src/lib/photo.ts";

async function jpegFixture({ width, height, noise }) {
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
    .jpeg({ quality: 92 })
    .toBuffer();
}

const checks = [];
const check = (name, fn) => checks.push([name, fn]);

check("a valid JPEG becomes a downscaled, smaller WebP", async () => {
  const original = await jpegFixture({ width: 1500, height: 1100, noise: 0.45 });
  const result = await compressPhoto(new File([original], "photo.jpg"));

  assert.ok(result && "buffer" in result, `expected a buffer, got ${result?.error ?? "null"}`);
  assert.ok(result.buffer.length < original.length, `stored ${result.buffer.length}B should be smaller than ${original.length}B`);

  const meta = await sharp(result.buffer).metadata();
  assert.equal(meta.format, "webp");
  assert.ok(meta.width <= 1600 && meta.height <= 1600);
});

check("an oversized input is refused before anything is compressed", async () => {
  const tooBig = await jpegFixture({ width: 3200, height: 2400, noise: 1 });
  assert.ok(tooBig.length > 5 * 1024 * 1024, `fixture should exceed 5 MB, got ${tooBig.length}`);

  const result = await compressPhoto(new File([tooBig], "photo.jpg"));
  assert.ok(result && "error" in result, "should reject with an error");
  assert.match(result.error, /larger than 5 MB/);
});

check("a renamed executable is refused by its magic bytes", async () => {
  const exe = Buffer.concat([Buffer.from([0x4d, 0x5a]), Buffer.alloc(1024, 7)]);
  const result = await compressPhoto(new File([exe], "photo.jpg"));
  assert.ok(result && "error" in result, "should reject with an error");
  assert.match(result.error, /must be JPEG, PNG, or WebP/);
});

check("valid magic bytes with a corrupt body are refused by the decoder", async () => {
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const corrupt = Buffer.concat([pngMagic, Buffer.alloc(2048, 9)]);
  const result = await compressPhoto(new File([corrupt], "photo.png"));
  assert.ok(result && "error" in result, "should reject with an error");
  assert.match(result.error, /could not be read as an image/);
});

check("an empty or missing file means no photo, not an error", async () => {
  const empty = await compressPhoto(new File([], "photo.jpg"));
  assert.equal(empty, null);
  const missing = await compressPhoto(null);
  assert.equal(missing, null);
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

console.log(failed === 0 ? `\nAll ${checks.length} checks passed.` : `\n${failed} check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);