"use server";

import { redirect } from "next/navigation";
import mongoose from "mongoose";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/session";
import Conversation, { pairKeyOf } from "@/models/Conversation";
import Post from "@/models/Post";

function field(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

function fail(path: string, code: string): never {
  redirect(`${path}?error=${code}`);
}

// Participants are stored in a fixed order so both sides of a pair agree on
// the array; pairKeyOf sorts independently, so the key is order-free either way.
function pair(a: mongoose.Types.ObjectId, b: mongoose.Types.ObjectId) {
  return [a, b].sort((x, y) => x.toString().localeCompare(y.toString()));
}

export async function startConversation(formData: FormData): Promise<void> {
  const user = await currentUser();
  if (!user) redirect("/login");

  const postId = field(formData, "postId");
  if (!mongoose.isValidObjectId(postId)) redirect("/posts?error=not-found");

  await db();
  const post = await Post.findById(postId).select("poster status").lean();
  if (!post) redirect("/posts?error=not-found");

  if (post.status === "deleted") {
    redirect(`/posts/${postId}`);
  }

  if (post.poster.equals(user._id)) {
    fail(`/posts/${postId}`, "own-post");
  }

  const participants = pair(user._id, post.poster);
  const pairKey = pairKeyOf(postId, participants);
  let conversation = await Conversation.findOne({ pairKey });

  if (!conversation) {
    try {
      conversation = await Conversation.create({ post: postId, participants });
    } catch (error) {
      // Two clicks at once can both miss the read above; the unique index
      // rejects the loser, so fall back to the winner's thread. Mongoose 9
      // rethrows the raw driver error, which is not a mongoose.Error, so the
      // duplicate key is matched on its code alone.
      if ((error as { code?: unknown }).code !== 11000) throw error;
      conversation = await Conversation.findOne({ pairKey });
    }
  }

  // Only a race on the fallback read can leave this empty; do not redirect a
  // thread id of undefined.
  if (!conversation) redirect("/messages");

  redirect(`/messages?c=${conversation._id}`);
}

export async function sendMessage(formData: FormData): Promise<void> {
  const user = await currentUser();
  if (!user) redirect("/login");

  const conversationId = field(formData, "conversationId");
  if (!mongoose.isValidObjectId(conversationId)) redirect("/messages");

  const body = field(formData, "body");
  if (!body || body.length > 2000) {
    redirect(`/messages?c=${conversationId}&error=empty`);
  }

  await db();
  const conversation = await Conversation.findOneAndUpdate(
    { _id: conversationId, participants: user._id },
    {
      $push: { messages: { sender: user._id, body, createdAt: new Date() } },
      $set: { lastMessageAt: new Date() },
    },
    { new: true },
  );

  // A non-participant gets the same answer as a missing thread, so the URL
  // cannot be used to discover that a conversation exists.
  if (!conversation) redirect("/messages");

  redirect(`/messages?c=${conversationId}`);
}