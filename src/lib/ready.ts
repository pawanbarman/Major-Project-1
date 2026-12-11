import { connection } from "next/server";
import { db } from "./db";

// connection() only opts a page out of prerendering; it does not open the
// socket. Without this, model calls queue in the Mongoose buffer and time out.
// Kept out of db.ts so plain-Node scripts can import the connection alone.
export async function ready(): Promise<void> {
  await connection();
  await db();
}