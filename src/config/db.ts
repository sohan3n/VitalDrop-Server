import { MongoClient, Db } from "mongodb";
import { env } from "./env.js";

let client = new MongoClient(env.MONGODB_URI);

let dbInstance: Db | null = null;
/**
 * Cached connection promise: on Vercel serverless, several invocations can
 * warm up at the same time — they all await this single promise instead of
 * opening parallel connections (and a failed attempt can be retried).
 */
let connectionPromise: Promise<Db> | null = null;
let lastVerifiedAt = 0;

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
      lastVerifiedAt = Date.now();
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

function isDeadTopology(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === "MongoTopologyClosedError" ||
    error.name === "MongoNetworkError" ||
    error.name === "MongoServerSelectionError" ||
    error.message.includes("topology was closed")
  );
}

/**
 * Serverless safety net against stale/dead topologies on warm Vercel
 * instances: ping at most once per 30s; if the topology is closed, drop the
 * client and rebuild a fresh connection instead of failing every request.
 */
export async function ensureMongoConnected(): Promise<Db> {
  if (!dbInstance) return connectDB();
  if (Date.now() - lastVerifiedAt < 30_000) return dbInstance;

  try {
    await dbInstance.command({ ping: 1 });
    lastVerifiedAt = Date.now();
    return dbInstance;
  } catch (error) {
    if (!isDeadTopology(error)) throw error;
    console.error("MongoDB topology closed — rebuilding connection:", error);
    dbInstance = null;
    connectionPromise = null;
    lastVerifiedAt = 0;
    try {
      await client.close(true);
    } catch {
      // Client already dead — nothing to close.
    }
    client = new MongoClient(env.MONGODB_URI);
    return connectDB();
  }
}

export function getDB(): Db {
  if (!dbInstance) {
    throw new Error("Database not initialized. Call connectDB() first.");
  }
  return dbInstance;
}
