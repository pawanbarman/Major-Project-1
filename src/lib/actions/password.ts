"use server";

import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth";
import { sendPasswordResetEmail } from "@/lib/mail";
import User from "@/models/User";
import PasswordResetToken from "@/models/PasswordResetToken";

export type PasswordFormState = { error: string | null; sent?: boolean; message?: string };

const MAX_REQUESTS_PER_HOUR = 3;
const TOKEN_TTL_MINUTES = 30;

// isTokenStale compares whole seconds, so a password change has to invalidate
// every token issued up to the end of the second it happened in. Rounding the
// stamp up to the next second boundary is what makes a session minted in that
// same second die, and that session is the one the reset exists to kill. A
// token minted from the next second onward is unaffected, so a user cannot be
// locked out of their own fresh sign-in.
//
// Registration is untouched: User.passwordChangedAt defaults to Date.now(), so
// a new account's own cookie stays valid, which is the phase 1 bug.
function nextSecondBoundary(): Date {
  return new Date((Math.floor(Date.now() / 1000) + 1) * 1000);
}

// One string for every outcome, so the reply cannot be used to discover whether
// an address is registered.
const ACKNOWLEDGED = "If an account exists for that address, a reset link is on its way.";

function field(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function requestPasswordReset(
  _prev: PasswordFormState,
  formData: FormData,
): Promise<PasswordFormState> {
  const email = field(formData, "email").toLowerCase();
  if (!email) return { error: "Enter your email address." };

  await db();
  const user = await User.findOne({ email });

  if (user && user.status === "active") {
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recent = await PasswordResetToken.countDocuments({
      user: user._id,
      createdAt: { $gte: hourAgo },
    });

    if (recent >= MAX_REQUESTS_PER_HOUR) {
      // Deliberately the same answer as success: saying "too many" here would
      // confirm the address is registered.
      console.warn(`password reset rate limit hit for ${email}`);
    } else {
      // Older tokens are left in place. Deleting them would keep the count
      // pinned at one and the limit above could never trigger. The TTL index
      // clears them, and each token is single use, so an older emailed link
      // only ever spends its own request.
      const token = randomBytes(32).toString("hex");
      const tokenHash = hashToken(token);
      await PasswordResetToken.create({
        user: user._id,
        tokenHash,
        expiresAt: new Date(Date.now() + TOKEN_TTL_MINUTES * 60 * 1000),
      });

      try {
        await sendPasswordResetEmail(user.email, token);
      } catch (error) {
        // Do not leave a usable token behind for a mail that never arrived.
        await PasswordResetToken.deleteOne({ user: user._id, tokenHash });
        console.error("password reset email failed", error);
      }
    }
  }

  return { error: null, sent: true, message: ACKNOWLEDGED };
}

export async function resetPassword(
  _prev: PasswordFormState,
  formData: FormData,
): Promise<PasswordFormState> {
  const token = field(formData, "token");
  const password = String(formData.get("password") ?? "");

  if (!token) return { error: "This reset link is not valid." };

  const problem = passwordProblem(password);
  if (problem) return { error: problem };

  await db();
  const record = await PasswordResetToken.findOne({
    tokenHash: hashToken(token),
    expiresAt: { $gt: new Date() },
  });
  if (!record) {
    return {
      error: "This reset link has expired or has already been used. Request a new one.",
    };
  }

  const user = await User.findById(record.user);
  if (!user) {
    await PasswordResetToken.deleteOne({ _id: record._id });
    return { error: "This reset link is no longer valid." };
  }

  if (await verifyPassword(password, user.passwordHash)) {
    return { error: "Choose a password you have not used before." };
  }

  user.passwordHash = await hashPassword(password);
  // Every session token issued before this moment is now stale, which is what
  // locks out anyone holding a stolen cookie.
  user.passwordChangedAt = nextSecondBoundary();
  await user.save();

  await PasswordResetToken.deleteOne({ _id: record._id });

  redirect("/login?reset=1");
}