import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { ensureMongoConnected, getDB } from "./config/db.js";
import { authCheckRouter } from "./modules/auth/auth.route.js";
import { contactRouter } from "./modules/contact/contact.route.js";
import { requestRouter } from "./modules/request/request.route.js";
import { userRouter } from "./modules/user/user.route.js";
import { adminRouter } from "./modules/admin/admin.route.js";
import { donorRouter } from "./modules/donor/donor.route.js";
import { statsRouter } from "./modules/stats/stats.route.js";
import { fundingRouter } from "./modules/funding/funding.route.js";
import { chatRouter } from "./modules/chat/chat.route.js";

export const app = express();

app.use(helmet());
app.use(
  cors({
    // Comma-separated origins supported (prod + preview + local). Requests
    // without an `Origin` header (curl, health checks, server-to-server)
    // are always allowed — they are not browser cross-origin requests.
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      callback(null, env.CLIENT_ORIGINS.includes(origin));
    },
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  })
);
app.use(express.json({ limit: "1mb" }));
// SSLCommerz posts form callbacks — urlencoded parsing must run BEFORE all routes.
app.use(express.urlencoded({ extended: true }));
app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

/**
 * Serverless safety net: Vercel never runs `app.listen()`, so every
 * invocation must guarantee an active DB connection before any route runs.
 * Concurrent cold starts share one cached connection promise; a failure
 * answers with a clean JSON 503 instead of crashing the process.
 */
app.use(async (_req: Request, res: Response, next: NextFunction) => {
  try {
    await ensureMongoConnected();
    next();
  } catch (error) {
    console.error("Database unavailable:", error);
    if (!res.headersSent) {
      res.status(503).json({
        success: false,
        message: "Database unavailable. Please try again shortly.",
      });
    }
  }
});

// Root greeting route (Vercel serves `/` directly from this module).
app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({ success: true, service: "VitalDrop API", status: "running" });
});

app.get("/api/health", async (_req: Request, res: Response) => {
  try {
    await getDB().command({ ping: 1 });
    res.status(200).json({
      success: true,
      service: "VitalDrop API",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      success: false,
      service: "VitalDrop API",
      database: "disconnected",
    });
  }
});

// Better Auth JWT + RBAC verification endpoints
app.use("/api/auth-check", authCheckRouter);

// Public contact form (Zod-validated, no auth required)
app.use("/api/contact", contactRouter);

// Donation requests CRUD (public pending + authenticated management)
app.use("/api/requests", requestRouter);

// Authenticated user profile management
app.use("/api/users", userRouter);

// Admin-only user management
app.use("/api/admin", adminRouter);

// Public donor search
app.use("/api/donors", donorRouter);

// Admin & Volunteer dashboard statistics & charts
app.use("/api/dashboard", statsRouter);

// Mount route:
app.use("/api/fundings", fundingRouter);

app.use("/api/chat", chatRouter);

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global error handler
app.use(
  (
    err: Error & { type?: string; statusCode?: number },
    _req: Request,
    res: Response,
    _next: NextFunction
  ) => {
    // Malformed JSON body → clean 400 instead of a generic 500.
    if (err.type === "entity.parse.failed") {
      res.status(400).json({
        success: false,
        message: "Invalid JSON body. Please check your request payload.",
      });
      return;
    }

    console.error("Unhandled error:", err);
    res.status(err.statusCode && err.statusCode >= 400 ? err.statusCode : 500).json({
      success: false,
      message: env.NODE_ENV === "production" ? "Internal server error" : err.message,
    });
  }
);

// Vercel serverless entry (also re-exported by `api/index.ts`).
export default app;