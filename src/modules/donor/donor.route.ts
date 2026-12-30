import { Router, Request, Response } from "express";
import { getDB } from "../../config/db.js";
import { BLOOD_GROUPS } from "../request/request.validation.js";

export const donorRouter = Router();
const USER_COLLECTION = "user";
const COOLDOWN_DAYS = 90;

function computeEligibility(lastDonationDate: unknown) {
  // Tolerate legacy BSON Date values (older seed runs) as well as YYYY-MM-DD strings.
  if (lastDonationDate instanceof Date) {
    const diffDays = Math.floor(
      (Date.now() - lastDonationDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    const remaining = Math.max(0, COOLDOWN_DAYS - diffDays);
    return { isEligible: remaining === 0, daysUntilEligible: remaining };
  }
  if (typeof lastDonationDate !== "string" || !lastDonationDate.trim()) {
    return { isEligible: true, daysUntilEligible: 0 };
  }
  const lastDate = new Date(lastDonationDate);
  if (Number.isNaN(lastDate.getTime())) {
    return { isEligible: true, daysUntilEligible: 0 };
  }
  const diffDays = Math.floor((Date.now() - lastDate.getTime()) / (1000 * 60 * 60 * 24));
  const remaining = Math.max(0, COOLDOWN_DAYS - diffDays);
  return {
    isEligible: remaining === 0,
    daysUntilEligible: remaining,
  };
}

/**
 * GET /api/donors/search
 * Public donor search filtered by bloodGroup, district, and/or upazila.
 * Only returns active users and safe public fields (no private auth data).
 */
donorRouter.get("/search", async (req: Request, res: Response) => {
  try {
    const bloodGroup =
      typeof req.query.bloodGroup === "string" ? req.query.bloodGroup.trim() : "";
    const district =
      typeof req.query.district === "string" ? req.query.district.trim() : "";
    const upazila =
      typeof req.query.upazila === "string" ? req.query.upazila.trim() : "";

    // Requirement safety: return empty if no search filter was provided.
    if (!bloodGroup && !district && !upazila) {
      res.status(200).json({ success: true, data: [], meta: { total: 0 } });
      return;
    }

    // Active donors only: role "donor" (or legacy docs with no role field).
    const filter: Record<string, unknown> = {
      status: "active",
      $or: [{ role: "donor" }, { role: { $exists: false } }],
    };

    if (bloodGroup) {
      if (!(BLOOD_GROUPS as readonly string[]).includes(bloodGroup)) {
        res.status(400).json({ success: false, message: "Invalid blood group." });
        return;
      }
      filter.bloodGroup = bloodGroup;
    }
    if (district) filter.district = district;
    if (upazila) filter.upazila = upazila;

    const donors = await getDB()
      .collection(USER_COLLECTION)
      .find(filter)
      .project({
        name: 1,
        avatar: 1,
        image: 1,
        bloodGroup: 1,
        district: 1,
        upazila: 1,
        lastDonationDate: 1,
        isAvailable: 1,
        role: 1,
      })
      .sort({ name: 1 })
      .limit(100)
      .toArray();

    const data = donors.map((doc) => {
      const eligibility = computeEligibility(doc.lastDonationDate);
      return {
        id: String(doc._id),
        name: String(doc.name ?? ""),
        avatar: String(doc.avatar ?? doc.image ?? ""),
        bloodGroup: String(doc.bloodGroup ?? ""),
        district: String(doc.district ?? ""),
        upazila: String(doc.upazila ?? ""),
        lastDonationDate:
          doc.lastDonationDate instanceof Date
            ? doc.lastDonationDate.toISOString().slice(0, 10)
            : typeof doc.lastDonationDate === "string"
              ? doc.lastDonationDate
              : "",
        isAvailable: doc.isAvailable !== false,
        role: String(doc.role ?? "donor"),
        isEligible: eligibility.isEligible,
        daysUntilEligible: eligibility.daysUntilEligible,
      };
    });

    res.status(200).json({
      success: true,
      data,
      meta: { total: data.length },
    });
  } catch (error) {
    console.error("Failed to search donors:", error);
    res.status(500).json({ success: false, message: "Failed to search donors." });
  }
});