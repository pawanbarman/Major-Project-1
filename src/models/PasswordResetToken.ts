import mongoose, {
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";

const { Schema, model, models } = mongoose;

const PasswordResetTokenSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

PasswordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type PasswordResetTokenDoc = HydratedDocument<
  InferSchemaType<typeof PasswordResetTokenSchema>
>;

export default models.PasswordResetToken ??
  model("PasswordResetToken", PasswordResetTokenSchema);
