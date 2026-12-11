import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { db } from "@/lib/db";
import Conversation from "@/models/Conversation";

// Route handlers are not cached in Next 16, so no cache configuration. This
// feeds the polling navbar badge, which must always report the fresh count.
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ count: 0 });

  await db();
  const count = await Conversation.totalUnread(String(user._id));
  return NextResponse.json({ count });
}