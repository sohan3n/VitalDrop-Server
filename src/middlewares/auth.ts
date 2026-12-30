import type { NextFunction, Request, Response } from "express";
import { ObjectId } from "mongodb";
// Type-only import: erased at compile time, so no runtime require("jose") is emitted.
import type { JWTVerifyGetKey, JWTPayload } from "jose";
import { env } from "../config/env.js";
import { getDB } from "../config/db.js";
import type { AuthenticatedUser } from "../types/express.js";

/**
 * Better Auth's MongoDB adapter writes users to the `user` collection
 * (singular — `usePlural: false` is the adapter default). Express MUST read
 * the exact same collection so there is a single source of truth.
 */
export const USER_COLLECTION = "user";

let joseModulePromise: Promise<typeof import("jose")> | null = null;

/** Lazy singleton loader for `jose`. */
function loadJose(): Promise<typeof import("jose")> {
  if (!joseModulePromise) {
    // Dynamic import works in both CommonJS and ESM runtimes (prevents ERR_REQUIRE_ESM on Vercel).
    joseModulePromise = import("jose");
  }
  return joseModulePromise;
}

let remoteJwksPromise: Promise<JWTVerifyGetKey> | null = null;

/** Lazily created + cached JWKS client (one HTTP cache for the process). */
function getRemoteJwks(): Promise<JWTVerifyGetKey> {
  if (!remoteJwksPromise) {
    remoteJwksPromise = loadJose().then(({ createRemoteJWKSet }) =>
      createRemoteJWKSet(new URL(env.JWKS_URL), {
        // Refresh if the signing keys rotate.
        cooldownDuration: 30_000,
        cacheMaxAge: 10 * 60_000,
      })
    );
  }
  return remoteJwksPromise;
}

function isJwksFetchFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  return (
    code === "ERR_JWKS_FETCH_FAILED" ||
    code === "ERR_JWKS_NO_SUPPORTED_KEY" ||
    error.name === "JwksKeyNotFoundError" ||
    error.message.toLowerCase().includes("jwks")
  );
}

function normalizeUser(doc: Record<string, unknown>): AuthenticatedUser {
  const id = doc._id != null ? String(doc._id) : typeof doc.id === "string" ? doc.id : "";
  const asString = (value: unknown, fallback = "") =>
    typeof value === "string" ? value : fallback;

  return {
    id,
    email: asString(doc.email).toLowerCase(),
    name: asString(doc.name),
    role: asString(doc.role, "donor"),
    status: asString(doc.status, "active"),
    bloodGroup: asString(doc.bloodGroup),
    district: asString(doc.district),
    upazila: asString(doc.upazila),
    avatar: asString(doc.avatar),
    // Tolerate legacy BSON Date values (e.g. older seed runs) by normalizing to YYYY-MM-DD.
    lastDonationDate:
      doc.lastDonationDate instanceof Date
        ? doc.lastDonationDate.toISOString().slice(0, 10)
        : asString(doc.lastDonationDate),
    isAvailable: doc.isAvailable !== false,
  };
}

/**
 * Verifies `Authorization: Bearer <token>` against Better Auth's JWKS endpoint
 * and then re-fetches the **live** user document from MongoDB so that admin
 * blocks (`status === "blocked"`) and role changes apply immediately.
 */
export async function verifyToken(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      res.status(401).json({
        success: false,
        message: "Missing or malformed Authorization header.",
      });
      return;
    }

    const token = header.slice("Bearer ".length).trim();
    if (!token) {
      res.status(401).json({ success: false, message: "Missing access token." });
      return;
    }

    let payload: JWTPayload;
    try {
      const { jwtVerify } = await loadJose();
      const verified = await jwtVerify(token, await getRemoteJwks());
      payload = verified.payload;
    } catch (error) {
      if (isJwksFetchFailure(error)) {
        // The identity provider is unreachable — never crash the server.
        res.status(503).json({
          success: false,
          message: "Identity service is unavailable. Please try again shortly.",
        });
        return;
      }
      res.status(401).json({ success: false, message: "Invalid or expired token." });
      return;
    }

    const email =
      typeof payload.email === "string"
        ? payload.email.trim().toLowerCase()
        : undefined;
    const subject =
      typeof payload.sub === "string"
        ? payload.sub
        : typeof payload.id === "string"
          ? payload.id
          : undefined;

    if (!email && !subject) {
      res.status(401).json({ success: false, message: "Token is missing user identity." });
      return;
    }

    const collection = getDB().collection(USER_COLLECTION);

    // Live lookup: better to trust the database than a possibly stale JWT.
    let doc: Record<string, unknown> | null = null;
    if (email) {
      doc = await collection.findOne({ email });
    }
    if (!doc && subject) {
      // `sub` is the user id, not an email — try _id (string and ObjectId forms),
      // then fall back to a legacy email-shaped subject.
      doc = await collection.findOne({ _id: subject as unknown as ObjectId });
      if (!doc && ObjectId.isValid(subject)) {
        doc = await collection.findOne({ _id: new ObjectId(subject) });
      }
      if (!doc) {
        doc = await collection.findOne({ email: subject });
      }
    }

    if (!doc) {
      res.status(401).json({ success: false, message: "User no longer exists." });
      return;
    }

    req.user = normalizeUser(doc);
    next();
  } catch (error) {
    console.error("verifyToken failed:", error);
    res.status(500).json({ success: false, message: "Could not verify the request." });
  }
}

/** Blocks accounts that an administrator has blocked. */
export function verifyActiveUser(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Authentication required." });
    return;
  }
  if (req.user.status === "blocked") {
    res.status(403).json({
      success: false,
      message: "Your account is blocked. Contact an administrator.",
    });
    return;
  }
  next();
}

/** Admin-only routes. */
export function verifyAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Authentication required." });
    return;
  }
  if (req.user.role !== "admin") {
    res.status(403).json({ success: false, message: "Admin access required." });
    return;
  }
  if (req.user.status === "blocked") {
    res.status(403).json({
      success: false,
      message: "Your account is blocked. Contact an administrator.",
    });
    return;
  }
  next();
}

/** Admin or volunteer routes. */
export function verifyAdminOrVolunteer(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Authentication required." });
    return;
  }
  if (req.user.role !== "admin" && req.user.role !== "volunteer") {
    res.status(403).json({ success: false, message: "Admin or volunteer access required." });
    return;
  }
  if (req.user.status === "blocked") {
    res.status(403).json({
      success: false,
      message: "Your account is blocked. Contact an administrator.",
    });
    return;
  }
  next();
}
