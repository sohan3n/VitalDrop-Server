import { Router, type Request, type Response } from "express";

import { getDB } from "../../config/db.js";
import {
  contactMessageSchema,
  formatFieldErrors,
} from "./contact.validation.js";

/**
 * Public contact endpoint:
 *   POST /api/contact → validates with Zod, stores in `contactMessages`.
 * No auth required — the DB connection is guaranteed by the app-level
 * serverless middleware before this route ever runs.
 */
export const contactRouter = Router();

contactRouter.post("/", async (req: Request, res: Response) => {
  const parsed = contactMessageSchema.safeParse(req.body ?? {});

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Please fix the highlighted fields.",
      errors: formatFieldErrors(parsed.error),
    });
    return;
  }

  try {
    const { phone, ...rest } = parsed.data;
    const result = await getDB().collection("contactMessages").insertOne({
      ...rest,
      phone: phone ?? "",
      createdAt: new Date(),
    });

    res.status(201).json({
      success: true,
      message: "Message sent! Our team will contact you soon.",
      data: { id: result.insertedId },
    });
  } catch (error) {
    console.error("Contact message insert failed:", error);
    res.status(500).json({
      success: false,
      message: "Could not send your message right now. Please try again.",
    });
  }
});
