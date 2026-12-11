import mongoose from "mongoose";
import { db } from "../lib/db";
import { embedImage } from "../lib/match";
import Photo from "../models/Photo";
import type { FeatureVector } from "./featureExtractor";

// Cosine similarity, clamped to [0, 1] because the engine grades image evidence
// on the same scale as the text fields (>= 0.9 match, >= 0.4 partial).
export function cosineSimilarity(a: number[], b: number[]): number | null {
  if (a.length === 0 || a.length !== b.length) return null;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return null;
  return Math.max(0, dot / (Math.sqrt(normA) * Math.sqrt(normB)));
}

function photoId(url: string): string | null {
  const id = url.split("?")[0].split("/").filter(Boolean).pop();
  return id && mongoose.isValidObjectId(id) ? id : null;
}

// Loads the stored bytes behind a /api/photo/<id> URL and asks the ML service
// to embed them. Any missing piece is null, never a throw.
async function embedPhotoUrl(url: string): Promise<number[] | null> {
  const id = photoId(url);
  if (!id) return null;
  await db();
  const photo = await Photo.findById(id).select("data").lean().exec();
  if (!photo) return null;
  const data = Buffer.isBuffer(photo.data)
    ? photo.data
    : Buffer.from(photo.data.buffer ?? photo.data);
  return embedImage(data);
}

// The optional image hook handed to rankMatches. No image on either side, a
// failed lookup, or a down ML service all degrade to null (metadata-only
// scoring), so it can never break a matching run.
export async function imageSimilarityProvider(
  lost: FeatureVector,
  found: FeatureVector,
): Promise<number | null> {
  try {
    if (!lost.image || !found.image) return null;
    const [a, b] = await Promise.all([
      embedPhotoUrl(lost.image),
      embedPhotoUrl(found.image),
    ]);
    if (!a || !b) return null;
    return cosineSimilarity(a, b);
  } catch {
    return null;
  }
}
