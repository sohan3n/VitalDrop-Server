import { Router, Request, Response } from "express";
import { ObjectId, type Filter, type Document } from "mongodb";
import { getDB } from "../../config/db.js";
import { verifyToken, verifyAdmin } from "../../middlewares/auth.js";
import { updateUserStatusSchema, updateUserRoleSchema } from "./admin.validation.js";

export const adminRouter = Router();
const USER_COLLECTION = "user";

// Every route under /api/admin requires an authenticated Admin.
adminRouter.use(verifyToken, verifyAdmin);

function buildIdFilter(rawId: string): Filter<Document> | null {
  if (ObjectId.isValid(rawId)) {
    return { _id: new ObjectId(rawId) };
  }
  return rawId.trim().length > 0 ? { _id: rawId as unknown as ObjectId } : null;
}

function serializeAdminUser(doc: Record<string, unknown>) {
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
    createdAt: doc.createdAt ?? null,
  };
}

/**
 * GET /api/admin/users
 * Lists all users with optional ?status=active|blocked and ?page=&limit=.
 */
adminRouter.get("/users", async (req: Request, res: Response) => {
  try {
    const db = getDB();
    const filter: Filter<Document> = {};

    const status = typeof req.query.status === "string" ? req.query.status : "";
    if (status === "active" || status === "blocked") {
      filter.status = status;
    }

    const page = Math.max(1, Number.parseInt(String(req.query.page ?? "1"), 10) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(String(req.query.limit ?? "10"), 10) || 10)
    );
    const skip = (page - 1) * limit;

    const collection = db.collection(USER_COLLECTION);
    const [items, total] = await Promise.all([
      collection.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
      collection.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: items.map((doc) => serializeAdminUser(doc)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Failed to fetch users:", error);
    res.status(500).json({ success: false, message: "Failed to load users." });
  }
});

/**
 * PATCH /api/admin/users/:id/status
 * Block or unblock a user. Admin cannot block themselves.
 */
adminRouter.patch("/users/:id/status", async (req: Request, res: Response) => {
  try {
    const idFilter = buildIdFilter(String(req.params.id));
    if (!idFilter) {
      res.status(400).json({ success: false, message: "Invalid user ID." });
      return;
    }

    const parsed = updateUserStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid status value.",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const collection = getDB().collection(USER_COLLECTION);
    const target = await collection.findOne(idFilter);
    if (!target) {
      res.status(404).json({ success: false, message: "User not found." });
      return;
    }

    if (
      String(target.email ?? "").toLowerCase() === req.user!.email.toLowerCase() &&
      parsed.data.status === "blocked"
    ) {
      res.status(400).json({
        success: false,
        message: "You cannot block your own admin account.",
      });
      return;
    }

    const updated = await collection.findOneAndUpdate(
      idFilter,
      { $set: { status: parsed.data.status, updatedAt: new Date() } },
      { returnDocument: "after" }
    );

    res.status(200).json({
      success: true,
      message:
        parsed.data.status === "blocked"
          ? "User has been blocked."
          : "User has been unblocked.",
      data: updated ? serializeAdminUser(updated) : null,
    });
  } catch (error) {
    console.error("Failed to update user status:", error);
    res.status(500).json({ success: false, message: "Failed to update user status." });
  }
});

/**
 * PATCH /api/admin/users/:id/role
 * Promote/change user role (donor | volunteer | admin). Admin cannot demote themselves.
 */
adminRouter.patch("/users/:id/role", async (req: Request, res: Response) => {
  try {
    const idFilter = buildIdFilter(String(req.params.id));
    if (!idFilter) {
      res.status(400).json({ success: false, message: "Invalid user ID." });
      return;
    }

    const parsed = updateUserRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid role value.",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const collection = getDB().collection(USER_COLLECTION);
    const target = await collection.findOne(idFilter);
    if (!target) {
      res.status(404).json({ success: false, message: "User not found." });
      return;
    }

    if (
      String(target.email ?? "").toLowerCase() === req.user!.email.toLowerCase() &&
      parsed.data.role !== "admin"
    ) {
      res.status(400).json({
        success: false,
        message: "You cannot remove your own admin role.",
      });
      return;
    }

    const updated = await collection.findOneAndUpdate(
      idFilter,
      { $set: { role: parsed.data.role, updatedAt: new Date() } },
      { returnDocument: "after" }
    );

    res.status(200).json({
      success: true,
      message: `User role updated to "${parsed.data.role}".`,
      data: updated ? serializeAdminUser(updated) : null,
    });
  } catch (error) {
    console.error("Failed to update user role:", error);
    res.status(500).json({ success: false, message: "Failed to update user role." });
  }
});