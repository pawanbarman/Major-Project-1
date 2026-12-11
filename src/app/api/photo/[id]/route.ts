import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { db } from "@/lib/db";
import Photo from "@/models/Photo";

// Serves a stored photo. URLs are immutable ObjectIds, so the response is
// cached for a year and never needs revalidation.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return new NextResponse(null, { status: 404 });
  }

  await db();
  const photo = await Photo.findById(id).select("data").lean().exec();
  if (!photo) {
    return new NextResponse(null, { status: 404 });
  }

  // lean() can hand back a BSON Binary instead of a Buffer; normalize either.
  const data = Buffer.isBuffer(photo.data)
    ? photo.data
    : Buffer.from(photo.data.buffer ?? photo.data);

  return new NextResponse(data, {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(data.length),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}