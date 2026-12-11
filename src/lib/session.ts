import { cookies } from "next/headers";
import { db } from "./db";
import {
  createSessionToken,
  isTokenStale,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  verifySessionToken,
} from "./token";
import User, { type UserDoc } from "@/models/User";

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

export async function setSessionCookie(user: UserDoc): Promise<void> {
  const token = await createSessionToken(String(user._id), String(user.role));
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    ...cookieOptions,
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
}

export async function currentUser(): Promise<UserDoc | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload) return null;

  await db();
  const user = await User.findById(payload.sub).exec();
  if (!user) return null;

  if (isTokenStale(payload, user.passwordChangedAt)) return null;

  // A suspended account reads as signed out everywhere, not just on writes.
  // Without this the cookie still renders the navigation and every page, and
  // the only thing refusal happened was on mutations, which is not lockout.
  if (user.status !== "active") return null;

  return user;
}

export async function assertActive(): Promise<UserDoc> {
  const user = await currentUser();
  // A suspended account never reaches here, because currentUser hides it.
  if (!user) {
    throw new Error("Not signed in.");
  }
  return user;
}

export async function assertAdmin(): Promise<UserDoc> {
  const user = await assertActive();
  if (user.role !== "admin") {
    throw new Error("Not permitted.");
  }
  return user;
}

export type SafeUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  department?: string;
};

export function toSafeUser(user: UserDoc): SafeUser {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: String(user.role),
    department: user.department ?? undefined,
  };
}
