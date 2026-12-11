// Removes all seed/demo data before a production deploy: every post,
// conversation, password-reset token, photo, and every non-admin plublished
// account. The single admin account is kept so the site is not locked out
// (admins cannot be self-registered). Table-style output of what was removed
// and what remains.
//
// Run with: npm run clean:seed

import mongoose from "mongoose";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is not set. Copy .env.example to .env.local.");
  process.exit(1);
}

await mongoose.connect(uri);
const db = mongoose.connection.db;

const adminEmail = "admin@example.edu";

const removed = {
  posts: (await db.collection("posts").deleteMany({})).deletedCount,
  conversations: (await db.collection("conversations").deleteMany({})).deletedCount,
  passwordResetTokens: (
    await db.collection("passwordresettokens").deleteMany({})
  ).deletedCount,
  photos: (await db.collection("photos").deleteMany({})).deletedCount,
};

const removedUsers = await db
  .collection("users")
  .deleteMany({ email: { $ne: adminEmail } });

const remaining = {
  users: await db.collection("users").countDocuments(),
  posts: await db.collection("posts").countDocuments(),
  conversations: await db.collection("conversations").countDocuments(),
};

console.log("Removed:");
console.log(`  fake users (non-admin): ${removedUsers.deletedCount}`);
for (const [name, count] of Object.entries(removed)) {
  console.log(`  ${name}: ${count}`);
}
console.log("Remaining:");
console.log(`  users: ${remaining.users} (admin kept: ${adminEmail})`);
console.log(`  posts: ${remaining.posts}`);
console.log(`  conversations: ${remaining.conversations}`);

await mongoose.disconnect();