import mongoose, {
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";

const { Schema, model, models } = mongoose;

// Vercel serverless has no durable local disk, so an uploaded photo is stored
// as a binary doc here (in the same Atlas DB the app already uses) and served
// from /api/photo/[id] with immutable cache headers. Names are ObjectIds, so
// one doc per photo and no path traversal surface.
const PhotoSchema = new Schema(
  {
    data: { type: Buffer, required: true },
  },
  { timestamps: true },
);

export type PhotoDoc = HydratedDocument<InferSchemaType<typeof PhotoSchema>>;

export default models.Photo ?? model("Photo", PhotoSchema);