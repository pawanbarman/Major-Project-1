import mongoose from "mongoose";

const globalForMongoose = globalThis as unknown as {
  connectAttempt?: Promise<typeof mongoose>;
};

// The atlas DNS (SRV lookup) can fail transiently. Memoizing the rejection as
// well would turn a seconds-long blip into a permanent outage, so a failed
// attempt is cleared and the next call retries.
export function db(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set. Copy .env.example to .env.local.");
  }
  globalForMongoose.connectAttempt ??= mongoose.connect(uri).catch((error) => {
    globalForMongoose.connectAttempt = undefined;
    throw error;
  });
  return globalForMongoose.connectAttempt;
}
