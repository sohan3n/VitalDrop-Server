import { MongoClient, Db } from "mongodb";
import { env } from "./env.js";

const client = new MongoClient(env.MONGODB_URI);
let dbInstance: Db | null = null;

export async function connectDB(): Promise<Db> {
  if (dbInstance) return dbInstance;

  await client.connect();
  dbInstance = client.db(env.DB_NAME);

  // Verify connectivity
  await dbInstance.command({ ping: 1 });

  // Core unique indexes for data integrity & idempotency.
  // `user` is the collection Better Auth's MongoDB adapter writes to
  // (usePlural is false by default) — Express reads the same one.
  await Promise.all([
    dbInstance.collection("user").createIndex({ email: 1 }, { unique: true }),
    dbInstance
      .collection("fundings")
      .createIndex({ transactionId: 1 }, { unique: true }),
  ]);

  console.log(`MongoDB connected: ${env.DB_NAME}`);
  return dbInstance;
}

export function getDB(): Db {
  if (!dbInstance) {
    throw new Error("Database not initialized. Call connectDB() first.");
  }
  return dbInstance;
}