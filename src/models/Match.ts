import mongoose, {
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";

const { Schema, model, models } = mongoose;

export const MATCH_STATUSES = ["suggested", "confirmed", "dismissed"] as const;

// A persisted lost/found pairing. The compound unique index is what makes the
// persistence path idempotent: a second run that rediscovers the pair trips
// the index instead of creating a duplicate.
const MatchSchema = new Schema(
  {
    lostReportId: {
      type: Schema.Types.ObjectId,
      ref: "Post",
      required: true,
    },
    foundReportId: {
      type: Schema.Types.ObjectId,
      ref: "Post",
      required: true,
    },
    // Stored as a percentage (score * 100) for display/storage parity.
    score: { type: Number, required: true },
    status: { type: String, enum: MATCH_STATUSES, default: "suggested" },
  },
  { timestamps: true },
);

MatchSchema.index({ lostReportId: 1, foundReportId: 1 }, { unique: true });

export type MatchDoc = HydratedDocument<InferSchemaType<typeof MatchSchema>>;

export default models.Match ?? model("Match", MatchSchema);
