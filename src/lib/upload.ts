import { compressPhoto } from "./photo";
import { db } from "./db";
import Photo from "../models/Photo";

export type PhotoResult = {
  url: string | null;
  error: string | null;
  // Same bytes that are stored, exposed for downstream work (e.g. ML embed).
  buffer: Buffer | null;
};

// Saves the compressed image to MongoDB (the only durable store on Vercel's
// serverless functions) and returns its serving URL. The URL is an immutable
// /api/photo/<id> path so it can be cached aggressively.
export async function savePhoto(input: FormDataEntryValue | null): Promise<PhotoResult> {
  const result = await compressPhoto(input);
  if (!result) return { url: null, error: null, buffer: null };
  if ("error" in result) return { url: null, error: result.error, buffer: null };

  await db();
  const photo = await Photo.create({ data: result.buffer });
  return { url: `/api/photo/${photo._id}`, error: null, buffer: result.buffer };
}