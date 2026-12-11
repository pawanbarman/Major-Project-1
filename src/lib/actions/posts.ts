"use server";

import { redirect } from "next/navigation";
import mongoose from "mongoose";
import { CATEGORIES, LOCATIONS } from "@/constants";
import { db } from "@/lib/db";
import { embedImage } from "@/lib/match";
import { savePhoto } from "@/lib/upload";
import { currentUser } from "@/lib/session";
import Post, { POST_TYPES } from "@/models/Post";

export type PostFormState = { error: string | null };

function field(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

export async function createPost(
  _prev: PostFormState,
  formData: FormData,
): Promise<PostFormState> {
  const user = await currentUser();
  if (!user) return { error: "Sign in to post an item." };
  if (user.status !== "active") {
    return { error: "This account has been suspended." };
  }

  const type = field(formData, "type");
  const title = field(formData, "title");
  const description = field(formData, "description");
  const category = field(formData, "category");
  const location = field(formData, "location");
  const dateRaw = field(formData, "dateLostOrFound");

  if (!POST_TYPES.includes(type as (typeof POST_TYPES)[number])) {
    return { error: "Choose whether you lost or found this item." };
  }
  if (!title || title.length > 120) {
    return { error: "Give the item a title of up to 120 characters." };
  }
  if (!description || description.length > 2000) {
    return { error: "Describe the item so it can be identified." };
  }
  if (!CATEGORIES.includes(category as (typeof CATEGORIES)[number])) {
    return { error: "Choose a category." };
  }
  const customCategory =
    category === "other" ? field(formData, "customCategory") : "";
  if (category === "other" && !customCategory) {
    return { error: "Write your own category, or pick one from the list." };
  }
  if (customCategory.length > 60) {
    return { error: "Keep your category under 60 characters." };
  }
  if (!LOCATIONS.includes(location as (typeof LOCATIONS)[number])) {
    return { error: "Choose a location." };
  }
  const customLocation =
    location === "Other" ? field(formData, "customLocation") : "";
  if (location === "Other" && !customLocation) {
    return { error: "Write your own location, or pick one from the list." };
  }
  if (customLocation.length > 60) {
    return { error: "Keep your location under 60 characters." };
  }

  const dateLostOrFound = new Date(dateRaw);
  if (Number.isNaN(dateLostOrFound.getTime())) {
    return { error: "Give a valid date." };
  }
  if (dateLostOrFound.getTime() > Date.now()) {
    return { error: "The date cannot be in the future." };
  }

  const photo = await savePhoto(formData.get("photo"));
  if (photo.error) return { error: photo.error };

  // Embed once at creation time. null on failure or no photo; match scoring
  // later simply skips posts without one (degraded mode, never fails the post).
  const embedding = photo.buffer ? await embedImage(photo.buffer) : null;

  await db();
  const post = await Post.create({
    type,
    title,
    description,
    category,
    customCategory: customCategory || undefined,
    location,
    customLocation: customLocation || undefined,
    dateLostOrFound,
    photoUrl: photo.url ?? undefined,
    embedding: embedding ?? undefined,
    poster: user._id,
  });

  redirect(`/posts/${post._id}`);
}

// The owner check and the status check both live in the update filter, so the
// transition is a single atomic write and cannot be raced by a second request.
// Only when that comes back empty do we pay for a read, to say why.
async function fail(postId: string, userId: mongoose.Types.ObjectId) {
  const existing = await Post.findById(postId).select("poster status").lean();
  if (!existing) redirect("/posts?error=not-found");
  if (!existing.poster.equals(userId)) {
    redirect(`/posts/${postId}?error=forbidden`);
  }
  redirect(`/posts/${postId}?error=not-open`);
}

export async function resolvePost(formData: FormData): Promise<void> {
  const user = await currentUser();
  if (!user) redirect("/login");

  const postId = field(formData, "postId");
  if (!mongoose.isValidObjectId(postId)) redirect("/posts?error=not-found");

  await db();
  const updated = await Post.findOneAndUpdate(
    { _id: postId, poster: user._id, status: "open" },
    { status: "resolved", resolvedAt: new Date() },
  );
  if (!updated) await fail(postId, user._id);

  redirect(`/posts/${postId}?resolved=1`);
}

export async function deletePost(formData: FormData): Promise<void> {
  const user = await currentUser();
  if (!user) redirect("/login");

  const postId = field(formData, "postId");
  if (!mongoose.isValidObjectId(postId)) redirect("/posts?error=not-found");

  await db();
  const updated = await Post.findOneAndUpdate(
    { _id: postId, poster: user._id, status: "open" },
    { status: "deleted", deletedAt: new Date() },
  );
  if (!updated) await fail(postId, user._id);

  redirect(`/posts/${postId}`);
}
