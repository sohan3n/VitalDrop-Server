import { Router } from "express";
import {
  verifyAdmin,
  verifyActiveUser,
  verifyToken,
} from "../../middlewares/auth.js";

/**
 * Lightweight end-to-end verification routes:
 *   GET /api/auth-check/me      → returns the live user attached by verifyToken
 *   GET /api/auth-check/active  → verifyToken + verifyActiveUser
 *   GET /api/auth-check/admin   → verifyToken + verifyAdmin
 */
export const authCheckRouter = Router();

authCheckRouter.get("/me", verifyToken, (req, res) => {
  res.status(200).json({ success: true, user: req.user });
});

authCheckRouter.get("/active", verifyToken, verifyActiveUser, (_req, res) => {
  res.status(200).json({ success: true, message: "Active user verified" });
});

authCheckRouter.get("/admin", verifyToken, verifyAdmin, (_req, res) => {
  res.status(200).json({ success: true, message: "Admin verified" });
});
