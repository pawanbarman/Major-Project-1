import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { currentUser } from "@/lib/session";
import { db } from "@/lib/db";
import Conversation, { countUnread } from "@/models/Conversation";
import { toChatMessages } from "@/lib/chat";

// Route handlers are not cached in Next 16, so no cache configuration.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await currentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  await db();

  // The participant check is the route's own, not the page's. A non-participant
  // gets the same 404 as a missing thread so the URL reveals nothing.
  const conversation = await Conversation.findOne({
    _id: id,
    participants: user._id,
  })
    .select("messages reads")
    .lean()
    .exec();

  if (!conversation) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  // The thread is on screen while this endpoint is polled, so anything new is
  // read. Only write when there is something to clear, so an idle tab is not
  // rewriting the document every poll.
  if (
    countUnread(conversation.messages, conversation.reads, String(user._id)) > 0
  ) {
    await Conversation.markConversationRead(id, String(user._id));
  }

  return NextResponse.json({
    messages: toChatMessages(conversation.messages, String(user._id)),
  });
}