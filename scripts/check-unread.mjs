import { db } from "../src/lib/db.ts";
import Conversation, { countUnread } from "../src/models/Conversation.ts";
import mongoose from "mongoose";

let created = [];
try {
  await db();

  const a = new mongoose.Types.ObjectId();
  const b = new mongoose.Types.ObjectId();
  const now = new Date();
  const earlier = new Date(now.getTime() - 60_000);

  const conv = await Conversation.create({
    post: new mongoose.Types.ObjectId(),
    participants: [a, b],
    messages: [
      { sender: a, body: "older from a", createdAt: earlier },
      { sender: b, body: "older from b", createdAt: earlier },
    ],
    reads: {},
  });
  created.push(conv._id.toString());

  const uidA = String(a);
  const uidB = String(b);

  const check = (name, actual, expected) => {
    if (actual !== expected) {
      throw new Error(`${name}: expected ${expected}, got ${actual}`);
    }
    console.log(`ok   ${name}`);
  };

  check(
    "others' messages count as unread",
    countUnread(conv.messages, conv.reads, uidA),
    1,
  );
  check("own messages are never unread", countUnread(conv.messages, conv.reads, uidB), 1);

  await Conversation.markConversationRead(String(conv._id), uidA);
  check("read entry clears a's unread", await Conversation.totalUnread(uidA), 0);

  await Conversation.updateOne(
    { _id: conv._id },
    { $push: { messages: { sender: a, body: "new from a", createdAt: new Date() } } },
  );
  check("b keeps the old one plus the new one", await Conversation.totalUnread(uidB), 2);
  check("a's own new message is not unread to a", await Conversation.totalUnread(uidA), 0);

  await Conversation.markConversationRead(String(conv._id), uidB);
  check("read entry clears b's unread", await Conversation.totalUnread(uidB), 0);

  console.log("");
  console.log("unread counting works");
} finally {
  if (created.length) {
    await Conversation.deleteMany({ _id: { $in: created } });
  }
}