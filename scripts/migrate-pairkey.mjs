// One-off: backfill pairKey on every existing conversation, then reconcile the
// index set with the schema — creates pairKey_1 (unique) and drops the old
// multikey post_1_participants_1. Idempotent: a second run finds nothing to
// backfill and syncs to the same state.
// Run: node --env-file-if-exists=.env.local scripts/migrate-pairkey.mjs

const mongoose = (await import("mongoose")).default;
const { db } = await import("../src/lib/db.ts");
await db();

const { default: Conversation, pairKeyOf } = await import(
  "../src/models/Conversation.ts"
);
const collection = mongoose.connection.db.collection("conversations");

const before = await collection.indexes();
console.log("listIndexes() before:");
for (const index of before) console.log(" ", index.name, index.key, index.unique ? "(unique)" : "");

const rows = await collection.find({ pairKey: { $exists: false } }).toArray();
for (const row of rows) {
  await collection.updateOne(
    { _id: row._id },
    { $set: { pairKey: pairKeyOf(row.post, row.participants) } },
  );
}
console.log(`backfilled pairKey on ${rows.length} conversation(s)`);

await Conversation.syncIndexes();

const after = await collection.indexes();
console.log("listIndexes() after:");
for (const index of after) console.log(" ", index.name, index.key, index.unique ? "(unique)" : "");

await mongoose.disconnect();
