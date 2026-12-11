import mongoose, {
  type HydratedDocument,
  type InferSchemaType,
  type Model,
} from "mongoose";

const { Schema, model, models } = mongoose;

// Unread = messages from other people newer than the reader's last open time.
// No read entry means everything from others counts. Kept in this module (not
// chat.ts) so it has no imports and the plain-node check scripts can load it.
export function countUnread(
  messages: { sender: unknown; createdAt: Date }[] | undefined,
  reads: Record<string, unknown> | undefined,
  meId: string,
): number {
  const readAt = reads?.[meId];
  const since = readAt ? new Date(readAt as string | Date) : new Date(0);
  return (messages ?? []).filter(
    (m) => String(m.sender) !== meId && new Date(m.createdAt) > since,
  ).length;
}

const MessageSchema = new Schema(
  {
    sender: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

// One thread per (post, unordered participant pair). Scalar rather than a
// multikey on participants: a compound { post, participants } index generates
// one key per array element, so two different seekers of the same post both
// produce the (post, owner) key and collide.
export function pairKeyOf(post: unknown, participants: unknown[]): string {
  return `${String(post)}:${[...participants].map(String).sort().join(":")}`;
}

const ConversationSchema = new Schema(
  {
    post: {
      type: Schema.Types.ObjectId,
      ref: "Post",
      required: true,
      index: true,
    },
    participants: [
      { type: Schema.Types.ObjectId, ref: "User", required: true },
    ],
    messages: { type: [MessageSchema], default: [] },
    // Map of participant id -> last time that participant opened the thread.
    // Mixed, not a subdoc array, so marking read is one $set on a dynamic key
    // instead of a pipeline update.
    reads: { type: Object, default: {} },
    lastMessageAt: { type: Date, default: Date.now },
    pairKey: { type: String, required: true },
  },
  { timestamps: true },
);

ConversationSchema.pre("validate", function () {
  this.pairKey = pairKeyOf(this.post, this.participants);
});

ConversationSchema.index({ pairKey: 1 }, { unique: true });
ConversationSchema.index({ participants: 1, lastMessageAt: -1 });

export type ConversationDoc = HydratedDocument<
  InferSchemaType<typeof ConversationSchema>
>;

export interface ConversationModel extends Model<ConversationDoc> {
  markConversationRead(
    conversationId: string,
    meId: string,
    at?: Date,
  ): Promise<void>;
  totalUnread(meId: string): Promise<number>;
}

// Attach statics to the resolved model, not the schema: next dev can return a
// cached model built from an earlier schema (HMR), which would otherwise lack
// these methods.
const Conversation = (models.Conversation ??
  model("Conversation", ConversationSchema)) as ConversationModel;

Conversation.markConversationRead = async function (
  conversationId: string,
  meId: string,
  at?: Date,
) {
  await this.updateOne(
    { _id: conversationId, participants: meId },
    { $set: { [`reads.${meId}`]: at ?? new Date() } },
  );
};

Conversation.totalUnread = async function (meId: string) {
  const rows = (await this.find({ participants: meId })
    .select("messages.sender messages.createdAt reads")
    .lean()
    .exec()) as {
    messages?: { sender: unknown; createdAt: Date }[];
    reads?: Record<string, unknown>;
  }[];
  return rows.reduce(
    (sum: number, row) => sum + countUnread(row.messages, row.reads, meId),
    0,
  );
};

export default Conversation;
