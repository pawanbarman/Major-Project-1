import mongoose, {
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";
import { CATEGORIES, LOCATIONS } from "../constants";

const { Schema, model, models } = mongoose;

export const POST_TYPES = ["lost", "found"] as const;
export const POST_STATUSES = ["open", "resolved", "deleted"] as const;

const PostSchema = new Schema(
  {
    type: { type: String, enum: POST_TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    category: { type: String, enum: CATEGORIES, required: true },
    customCategory: { type: String, trim: true, maxlength: 60 },
    location: { type: String, enum: LOCATIONS, required: true },
    customLocation: { type: String, trim: true, maxlength: 60 },
    dateLostOrFound: { type: Date, required: true },
    photoUrl: { type: String },
    embedding: { type: [Number] },
    status: { type: String, enum: POST_STATUSES, default: "open" },
    poster: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    resolvedAt: { type: Date },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

PostSchema.index({ status: 1, type: 1, createdAt: -1 });
PostSchema.index({ title: "text", description: "text" });

export type PostDoc = HydratedDocument<InferSchemaType<typeof PostSchema>>;

export default models.Post ?? model("Post", PostSchema);
