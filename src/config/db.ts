import { MongoClient, Db } from "mongodb";
import { env } from "./env.js";

const client = new MongoClient(env.MONGODB_URI);

let dbInstance: Db | null = null;
/**
 * Cached connection promise: on Vercel serverless, several invocations can
 * warm up at the same time — they all await this single promise instead of
 * opening parallel connections (and a failed attempt can be retried).
 */
let connectionPromise: Promise<Db> | null = null;

export function connectDB(): Promise<Db> {
  // Warm instance: reuse immediately.
  if (dbInstance) return Promise.resolve(dbInstance);

  if (!connectionPromise) {
    connectionPromise = (async () => {
      await client.connect();
      const db = client.db(env.DB_NAME);

      // Verify connectivity
      await db.command({ ping: 1 });

      // Core unique indexes for data integrity & idempotency.
      // `user` is the collection Better Auth's MongoDB adapter writes to
      // (usePlural is false by default) — Express reads the same one.
      await Promise.all([
        db.collection("user").createIndex({ email: 1 }, { unique: true }),
        db.collection("fundings").createIndex({ transactionId: 1 }, { unique: true }),
      ]);

      dbInstance = db;
      console.log(`MongoDB connected: ${env.DB_NAME}`);
      return db;
    })().catch((error) => {
      // Allow the next invocation to retry instead of caching a dead promise.
      connectionPromise = null;
      throw error;
    });
  }

  return connectionPromise;
}

export function getDB(): Db {
  if (!dbInstance) {
    throw new Error("Database not initialized. Call connectDB() first.");
  }
  return dbInstance;
}
