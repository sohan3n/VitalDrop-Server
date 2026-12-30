import { Router, Request, Response } from "express";
import { getDB } from "../../config/db.js";
import { verifyToken } from "../../middlewares/auth.js";
import { updateProfileSchema } from "./user.validation.js";

export const userRouter = Router();
const USER_COLLECTION = "user";

function serializeUser(doc: Record<string, unknown>) {
  return {
    id: String(doc._id),
    name: String(doc.name ?? ""),
    email: String(doc.email ?? "").toLowerCase(),
    avatar: String(doc.avatar ?? doc.image ?? ""),
    bloodGroup: String(doc.bloodGroup ?? ""),
    district: String(doc.district ?? ""),
    upazila: String(doc.upazila ?? ""),
    role: String(doc.role ?? "donor"),
    status: String(doc.status ?? "active"),
    lastDonationDate:
      doc.lastDonationDate instanceof Date
        ? doc.lastDonationDate.toISOString().slice(0, 10)
        : typeof doc.lastDonationDate === "string"
          ? doc.lastDonationDate
          : "",
    isAvailable: doc.isAvailable !== false,
    createdAt: doc.createdAt ?? null,
  };
}

/**
 * GET /api/users/profile
 * Returns the authenticated user's profile.
 */
userRouter.get("/profile", verifyToken, async (req: Request, res: Response) => {
  try {
    const doc = await getDB()
      .collection(USER_COLLECTION)
      .findOne({ email: req.user!.email.toLowerCase() });

    if (!doc) {
      res.status(404).json({ success: false, message: "User profile not found." });
      return;
    }

    res.status(200).json({
      success: true,
      data: serializeUser(doc),
    });
  } catch (error) {
    console.error("Failed to fetch profile:", error);
    res.status(500).json({ success: false, message: "Failed to load profile." });
  }
});

/**
 * PATCH /api/users/profile
 * Updates allowed profile fields ONLY. email, role, and status are immutable here.
 */
userRouter.patch("/profile", verifyToken, async (req: Request, res: Response) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const email = req.user!.email.toLowerCase();
    const updates: Record<string, unknown> = {
      ...parsed.data,
      updatedAt: new Date(),
    };

    const collection = getDB().collection(USER_COLLECTION);
    const updated = await collection.findOneAndUpdate(
      { email },
      { $set: updates },
      { returnDocument: "after" }
    );

    if (!updated) {
      res.status(404).json({ success: false, message: "User profile not found." });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      data: serializeUser(updated),
    });
  } catch (error) {
    console.error("Failed to update profile:", error);
    res.status(500).json({ success: false, message: "Failed to update profile." });
  }
});