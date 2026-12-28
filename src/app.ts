import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { getDB } from "./config/db.js";
import { authCheckRouter } from "./modules/auth/auth.route.js";

export const app = express();

app.use(helmet());
app.use(
  cors({
    origin: [env.CLIENT_URL],
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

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

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("Unhandled error:", err);
  res.status(500).json({
    success: false,
    message: env.NODE_ENV === "production" ? "Internal server error" : err.message,
  });
});