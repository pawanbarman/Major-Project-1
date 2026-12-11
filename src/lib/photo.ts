import sharp from "sharp";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_DIMENSION = 1600;

export type CompressResult = { buffer: Buffer } | { error: string };

// The client-declared type and filename are never trusted; the magic bytes
// decide. Anything that passes here still has to decode inside sharp.
function sniffedFormat(bytes: Buffer): "jpeg" | "png" | "webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "png";
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

// Pure: validates, sniffs, and compresses to a bounded WebP. No I/O, so the
// trust boundary is testable without a server or a database. Returns null
// when no photo was supplied (the photo is optional, and a present-but-empty
// file input also counts as none).
export async function compressPhoto(
  input: FormDataEntryValue | null,
): Promise<CompressResult | null> {
  const file = input instanceof File && input.size > 0 ? input : null;
  if (!file) return null;

  if (file.size > MAX_BYTES) {
    return { error: "That photo is larger than 5 MB. Please use a smaller one." };
  }

  const bytes = Buffer.from(await file.arrayBuffer());

  if (!sniffedFormat(bytes)) {
    return { error: "Photos must be JPEG, PNG, or WebP images." };
  }

  try {
    const buffer = await sharp(bytes)
      .rotate() // bake EXIF orientation before resizing
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    return { buffer };
  } catch {
    return { error: "That file could not be read as an image." };
  }
}