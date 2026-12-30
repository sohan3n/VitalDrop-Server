import { Router, Request, Response } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import {
  verifyToken,
  verifyActiveUser,
  verifyAdminOrVolunteer,
} from "../../middlewares/auth.js";
import {
  createRequestSchema,
  updateRequestSchema,
  updateStatusSchema,
  DONATION_STATUSES,
  BLOOD_GROUPS,
} from "./request.validation.js";

export const requestRouter = Router();
const COLLECTION = "donationRequests";

function parsePagination(query: Request["query"], defaultLimit = 10) {
  const page = Math.max(1, Number.parseInt(String(query.page ?? "1"), 10) || 1);
  const limit = Math.min(
    50,
    Math.max(
      1,
      Number.parseInt(String(query.limit ?? String(defaultLimit)), 10) || defaultLimit
    )
  );
  return { page, limit, skip: (page - 1) * limit };
}

function serializeRequest(doc: Record<string, unknown>, includePhone = false) {
  return {
    id: String(doc._id),
    requesterId: doc.requesterId ?? "",
    requesterName: doc.requesterName ?? "",
    requesterEmail: doc.requesterEmail ?? "",
    recipientName: doc.recipientName ?? "",
    recipientDistrict: doc.recipientDistrict ?? "",
    recipientUpazila: doc.recipientUpazila ?? "",
    hospitalName: doc.hospitalName ?? "",
    fullAddress: doc.fullAddress ?? "",
    bloodGroup: doc.bloodGroup ?? "",
    donationDate: doc.donationDate ?? "",
    donationTime: doc.donationTime ?? "",
    requestMessage: doc.requestMessage ?? "",
    urgency: doc.urgency ?? "standard",
    contactPhone: includePhone ? (doc.contactPhone ?? "") : "",
    status: doc.status ?? "pending",
    donorId: doc.donorId ?? null,
    donorName: doc.donorName ?? null,
    donorEmail: doc.donorEmail ?? null,
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}

/**
 * GET /api/requests/public
 * Public list of PENDING donation requests only (no private phone/email exposed).
 */
requestRouter.get("/public", async (req: Request, res: Response) => {
  try {
    const db = getDB();
    const filter: Record<string, unknown> = { status: "pending" };

    const bloodGroup = typeof req.query.bloodGroup === "string" ? req.query.bloodGroup : "";
    if (bloodGroup && (BLOOD_GROUPS as readonly string[]).includes(bloodGroup)) {
      filter.bloodGroup = bloodGroup;
    }

    const district = typeof req.query.district === "string" ? req.query.district.trim() : "";
    if (district) filter.recipientDistrict = district;

    const upazila = typeof req.query.upazila === "string" ? req.query.upazila.trim() : "";
    if (upazila) filter.recipientUpazila = upazila;

    const { page, limit, skip } = parsePagination(req.query, 12);
    const collection = db.collection(COLLECTION);

    const [items, total] = await Promise.all([
      collection
        .find(filter)
        .project({
          recipientName: 1,
          recipientDistrict: 1,
          recipientUpazila: 1,
          hospitalName: 1,
          bloodGroup: 1,
          donationDate: 1,
          donationTime: 1,
          urgency: 1,
          status: 1,
          createdAt: 1,
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      collection.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: items.map((doc) => ({
        id: String(doc._id),
        recipientName: doc.recipientName ?? "",
        recipientDistrict: doc.recipientDistrict ?? "",
        recipientUpazila: doc.recipientUpazila ?? "",
        hospitalName: doc.hospitalName ?? "",
        bloodGroup: doc.bloodGroup ?? "",
        donationDate: doc.donationDate ?? "",
        donationTime: doc.donationTime ?? "",
        urgency: doc.urgency ?? "standard",
        status: doc.status ?? "pending",
        createdAt: doc.createdAt ?? null,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Failed to fetch public donation requests:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load donation requests.",
    });
  }
});

/**
 * GET /api/requests/my
 * Logged-in user's own donation requests (supports ?status=&page=&limit=).
 */
requestRouter.get("/my", verifyToken, async (req: Request, res: Response) => {
  try {
    const db = getDB();
    const user = req.user!;
    const filter: Record<string, unknown> = {
      requesterEmail: user.email.toLowerCase(),
    };

    const status = typeof req.query.status === "string" ? req.query.status : "";
    if (status && (DONATION_STATUSES as readonly string[]).includes(status)) {
      filter.status = status;
    }

    const { page, limit, skip } = parsePagination(req.query, 10);
    const collection = db.collection(COLLECTION);

    const [items, total] = await Promise.all([
      collection.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
      collection.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: items.map((doc) => serializeRequest(doc, true)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Failed to fetch my donation requests:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load your donation requests.",
    });
  }
});

/**
 * GET /api/requests/all
 * Admin & Volunteer: view ALL users' donation requests with ?status=&page=&limit=.
 */
requestRouter.get(
  "/all",
  verifyToken,
  verifyAdminOrVolunteer,
  async (req: Request, res: Response) => {
    try {
      const db = getDB();
      const filter: Record<string, unknown> = {};

      const status = typeof req.query.status === "string" ? req.query.status : "";
      if (status && (DONATION_STATUSES as readonly string[]).includes(status)) {
        filter.status = status;
      }

      const { page, limit, skip } = parsePagination(req.query, 10);
      const collection = db.collection(COLLECTION);

      const [items, total] = await Promise.all([
        collection.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
        collection.countDocuments(filter),
      ]);

      res.status(200).json({
        success: true,
        data: items.map((doc) => serializeRequest(doc, true)),
        meta: {
          total,
          page,
          limit,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      });
    } catch (error) {
      console.error("Failed to fetch all donation requests:", error);
      res.status(500).json({
        success: false,
        message: "Failed to load donation requests.",
      });
    }
  }
);

/**
 * POST /api/requests
 * Active users only (blocked users rejected with 403). Status forced to "pending".
 */
requestRouter.post("/", verifyToken, verifyActiveUser, async (req: Request, res: Response) => {
  try {
    const parsed = createRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const user = req.user!;
    const now = new Date();
    const newDoc = {
      ...parsed.data,
      requesterId: user.id,
      requesterName: user.name,
      requesterEmail: user.email.toLowerCase(),
      status: "pending" as const,
      donorId: null,
      donorName: null,
      donorEmail: null,
      createdAt: now,
      updatedAt: now,
    };

    const result = await getDB().collection(COLLECTION).insertOne(newDoc);

    res.status(201).json({
      success: true,
      message: "Donation request created successfully.",
      data: serializeRequest({ ...newDoc, _id: result.insertedId }, true),
    });
  } catch (error) {
    console.error("Failed to create donation request:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create donation request.",
    });
  }
});

/**
 * GET /api/requests/:id
 * Private details page endpoint. Contact phone revealed only to owner, admin,
 * volunteer, or the donor who accepted the request.
 */
requestRouter.get("/:id", verifyToken, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: "Invalid request ID." });
      return;
    }

    const doc = await getDB().collection(COLLECTION).findOne({ _id: new ObjectId(id) });
    if (!doc) {
      res.status(404).json({ success: false, message: "Donation request not found." });
      return;
    }

    const user = req.user!;
    const isOwner = String(doc.requesterEmail ?? "").toLowerCase() === user.email.toLowerCase();
    const isAcceptedDonor =
      Boolean(doc.donorEmail) &&
      String(doc.donorEmail).toLowerCase() === user.email.toLowerCase();
    const isStaff = user.role === "admin" || user.role === "volunteer";

    res.status(200).json({
      success: true,
      data: serializeRequest(doc, isOwner || isAcceptedDonor || isStaff),
    });
  } catch (error) {
    console.error("Failed to fetch donation request:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load donation request.",
    });
  }
});

/**
 * PATCH /api/requests/:id/donate
 * Confirm donation: atomically transitions pending -> inprogress and records donor info.
 * Active users only. Blocks self-donation.
 */
requestRouter.patch(
  "/:id/donate",
  verifyToken,
  verifyActiveUser,
  async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      if (!ObjectId.isValid(id)) {
        res.status(400).json({ success: false, message: "Invalid request ID." });
        return;
      }

      const collection = getDB().collection(COLLECTION);
      const existing = await collection.findOne({ _id: new ObjectId(id) });
      if (!existing) {
        res.status(404).json({ success: false, message: "Donation request not found." });
        return;
      }

      const user = req.user!;
      if (String(existing.requesterEmail ?? "").toLowerCase() === user.email.toLowerCase()) {
        res.status(400).json({
          success: false,
          message: "You cannot donate to your own blood request.",
        });
        return;
      }

      if (existing.status !== "pending") {
        res.status(400).json({
          success: false,
          message: `This request is already "${existing.status}" and cannot be claimed.`,
        });
        return;
      }

      const updated = await collection.findOneAndUpdate(
        { _id: new ObjectId(id), status: "pending" },
        {
          $set: {
            status: "inprogress",
            donorId: user.id,
            donorName: user.name,
            donorEmail: user.email.toLowerCase(),
            updatedAt: new Date(),
          },
        },
        { returnDocument: "after" }
      );

      if (!updated) {
        res.status(409).json({
          success: false,
          message: "Another donor already confirmed this request.",
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: "Donation confirmed! Status is now in progress.",
        data: serializeRequest(updated, true),
      });
    } catch (error) {
      console.error("Failed to confirm donation:", error);
      res.status(500).json({
        success: false,
        message: "Failed to confirm donation.",
      });
    }
  }
);

/**
 * PATCH /api/requests/:id/status
 * Strict status state machine:
 * - Donor (owner only): inprogress -> done | canceled
 * - Admin / Volunteer: pending -> inprogress | canceled, inprogress -> done | canceled
 * - When marked "done" with a donorEmail, updates donor's lastDonationDate for 90-day cooldown.
 */
requestRouter.patch("/:id/status", verifyToken, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: "Invalid request ID." });
      return;
    }

    const parsed = updateStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid status value.",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const db = getDB();
    const collection = db.collection(COLLECTION);
    const existing = await collection.findOne({ _id: new ObjectId(id) });
    if (!existing) {
      res.status(404).json({ success: false, message: "Donation request not found." });
      return;
    }

    const user = req.user!;
    const currentStatus = String(existing.status ?? "pending");
    const nextStatus = parsed.data.status;
    const isOwner =
      String(existing.requesterEmail ?? "").toLowerCase() === user.email.toLowerCase();
    const isStaff = user.role === "admin" || user.role === "volunteer";

    if (!isOwner && !isStaff) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to update this request's status.",
      });
      return;
    }

    if (currentStatus === nextStatus) {
      res.status(200).json({
        success: true,
        message: `Request is already "${currentStatus}".`,
        data: serializeRequest(existing, true),
      });
      return;
    }

    const allowedTransitions: Record<string, string[]> = isStaff
      ? {
          pending: ["inprogress", "canceled"],
          inprogress: ["done", "canceled"],
          done: [],
          canceled: [],
        }
      : {
          pending: [],
          inprogress: ["done", "canceled"],
          done: [],
          canceled: [],
        };

    const allowed = allowedTransitions[currentStatus] ?? [];
    if (!allowed.includes(nextStatus)) {
      res.status(400).json({
        success: false,
        message: `Cannot change status from "${currentStatus}" to "${nextStatus}".`,
      });
      return;
    }

    const updated = await collection.findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { status: nextStatus, updatedAt: new Date() } },
      { returnDocument: "after" }
    );

    if (nextStatus === "done" && existing.donorEmail) {
      const todayIso = new Date().toISOString().split("T")[0];
      await db.collection("user").updateOne(
        { email: String(existing.donorEmail).toLowerCase() },
        { $set: { lastDonationDate: todayIso } }
      );
    }

    res.status(200).json({
      success: true,
      message: `Donation status updated to "${nextStatus}".`,
      data: updated ? serializeRequest(updated, true) : null,
    });
  } catch (error) {
    console.error("Failed to update donation status:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update donation status.",
    });
  }
});

/**
 * PATCH /api/requests/:id
 * Edit donation request — allowed ONLY for owner or Admin (not Volunteer).
 */
requestRouter.patch("/:id", verifyToken, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: "Invalid request ID." });
      return;
    }

    const parsed = updateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const collection = getDB().collection(COLLECTION);
    const existing = await collection.findOne({ _id: new ObjectId(id) });
    if (!existing) {
      res.status(404).json({ success: false, message: "Donation request not found." });
      return;
    }

    const user = req.user!;
    const isOwner = String(existing.requesterEmail ?? "").toLowerCase() === user.email.toLowerCase();
    if (!isOwner && user.role !== "admin") {
      res.status(403).json({
        success: false,
        message: "You do not have permission to edit this request.",
      });
      return;
    }

    const updates = { ...parsed.data, updatedAt: new Date() };
    await collection.updateOne({ _id: new ObjectId(id) }, { $set: updates });
    const updated = await collection.findOne({ _id: new ObjectId(id) });

    res.status(200).json({
      success: true,
      message: "Donation request updated successfully.",
      data: updated ? serializeRequest(updated, true) : null,
    });
  } catch (error) {
    console.error("Failed to update donation request:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update donation request.",
    });
  }
});

/**
 * DELETE /api/requests/:id
 * Delete donation request — allowed ONLY for owner or Admin (not Volunteer).
 */
requestRouter.delete("/:id", verifyToken, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: "Invalid request ID." });
      return;
    }

    const collection = getDB().collection(COLLECTION);
    const existing = await collection.findOne({ _id: new ObjectId(id) });
    if (!existing) {
      res.status(404).json({ success: false, message: "Donation request not found." });
      return;
    }

    const user = req.user!;
    const isOwner = String(existing.requesterEmail ?? "").toLowerCase() === user.email.toLowerCase();
    if (!isOwner && user.role !== "admin") {
      res.status(403).json({
        success: false,
        message: "You do not have permission to delete this request.",
      });
      return;
    }

    await collection.deleteOne({ _id: new ObjectId(id) });

    res.status(200).json({
      success: true,
      message: "Donation request deleted successfully.",
    });
  } catch (error) {
    console.error("Failed to delete donation request:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete donation request.",
    });
  }
});