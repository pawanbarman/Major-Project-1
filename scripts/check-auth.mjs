import assert from "node:assert/strict";
import {
  createSessionToken,
  isTokenStale,
  verifySessionToken,
} from "../src/lib/token.ts";
import {
  hashPassword,
  MIN_PASSWORD_LENGTH,
  passwordProblem,
  verifyPassword,
} from "../src/lib/auth.ts";

if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET is not set. Run with: npm run check:auth");
  process.exit(1);
}

const checks = [];
function check(name, fn) {
  checks.push([name, fn]);
}

check("password hashing round trip", async () => {
  const hash = await hashPassword("correct horse battery");
  assert.ok(hash !== "correct horse battery");
  assert.ok(await verifyPassword("correct horse battery", hash));
  assert.ok(!(await verifyPassword("wrong horse battery", hash)));
});

check("password policy rejects short passwords", () => {
  assert.ok(passwordProblem("a".repeat(MIN_PASSWORD_LENGTH - 1)));
  assert.equal(passwordProblem("a".repeat(MIN_PASSWORD_LENGTH)), null);
});

check("session token round trip", async () => {
  const token = await createSessionToken("507f1f77bcf86cd799439011", "student");
  const payload = await verifySessionToken(token);
  assert.equal(payload.sub, "507f1f77bcf86cd799439011");
  assert.equal(payload.role, "student");
});

check("tampered token is rejected", async () => {
  const token = await createSessionToken("507f1f77bcf86cd799439011", "student");
  const tampered = token.slice(0, -3) + "aaa";
  assert.equal(await verifySessionToken(tampered), null);
  assert.equal(await verifySessionToken("not-a-token"), null);
});

check("token minted before a password reset is stale", async () => {
  const token = await createSessionToken("507f1f77bcf86cd799439011", "student");
  const payload = await verifySessionToken(token);
  assert.ok(payload);

  const before = new Date((payload.iat + 60) * 1000);
  assert.ok(isTokenStale(payload, before), "should be stale after a reset");

  const earlier = new Date((payload.iat - 60) * 1000);
  assert.ok(!isTokenStale(payload, earlier), "should be valid before a reset");

  const sameSecond = new Date(payload.iat * 1000 + 750);
  assert.ok(
    !isTokenStale(payload, sameSecond),
    "a token issued in the same second as a password change must survive",
  );
});

check("registration persists a usable account and session", async () => {
  if (!process.env.MONGODB_URI) {
    console.log("     skipped: MONGODB_URI not set");
    return;
  }
  const { db } = await import("../src/lib/db.ts");
  const { default: User } = await import("../src/models/User.ts");
  await db();

  const email = `check-${Date.now()}@example.edu`;
  try {
    const created = await User.create({
      name: "Check Account",
      email,
      passwordHash: await hashPassword("a-long-enough-password"),
      role: "student",
      source: "self",
      status: "active",
    });

    const found = await User.findOne({ email }).exec();
    assert.ok(found, "user should exist");
    assert.ok(await verifyPassword("a-long-enough-password", found.passwordHash));
    assert.ok(
      !isTokenStale(await verifySessionToken(await createSessionToken(String(found._id), "student")), found.passwordChangedAt),
      "a fresh session must not be stale for a new account",
    );

    await User.deleteOne({ _id: created._id });
  } finally {
    await User.deleteMany({ email });
  }
});

let failed = 0;
for (const [name, fn] of checks) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(`     ${error.message}`);
  }
}

console.log(failed === 0 ? `\nAll ${checks.length} checks passed.` : `\n${failed} check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);
