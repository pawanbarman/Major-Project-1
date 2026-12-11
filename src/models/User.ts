import mongoose, {
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";

const { Schema, model, models } = mongoose;

export const ROLES = ["student", "staff", "admin"] as const;
export const USER_STATUSES = ["active", "suspended"] as const;
export const USER_SOURCES = ["admin", "self"] as const;

const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ROLES, default: "student" },
    department: { type: String, trim: true },
    studentId: { type: String, trim: true },
    source: { type: String, enum: USER_SOURCES, default: "self" },
    status: { type: String, enum: USER_STATUSES, default: "active" },
    passwordChangedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export type UserDoc = HydratedDocument<InferSchemaType<typeof UserSchema>>;

export default models.User ?? model("User", UserSchema);
