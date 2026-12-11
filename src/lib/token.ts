import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export type SessionPayload = {
  sub: string;
  role: string;
  iat: number;
};

// A token minted before the user's password last changed is no longer valid.
// This is what kills every existing session on every device after a reset,
// without needing a session table. Both sides are floored to whole seconds
// because the JWT `iat` claim only has second precision: without the floor, a
// password changed at T.750 would invalidate a token issued at T.000, which
// logs out an account the instant it is created.
export function isTokenStale(
  payload: SessionPayload,
  passwordChangedAt: Date,
): boolean {
  return payload.iat < Math.floor(passwordChangedAt.getTime() / 1000);
}

function secret(): Uint8Array {
  const value = process.env.JWT_SECRET;
  if (!value) {
    throw new Error("JWT_SECRET is not set. Copy .env.example to .env.local.");
  }
  return new TextEncoder().encode(value);
}

export async function createSessionToken(
  userId: string,
  role: string,
): Promise<string> {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(secret());
}

export async function verifySessionToken(
  token: string,
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.sub) return null;
    return {
      sub: payload.sub,
      role: String(payload.role ?? "student"),
      iat: payload.iat ?? 0,
    };
  } catch {
    return null;
  }
}
