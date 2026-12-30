import { z } from "zod";
import { BLOOD_GROUPS } from "../request/request.validation.js";

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(100).optional(),
    avatar: z.string().trim().url("Avatar must be a valid URL").or(z.literal("")).optional(),
    bloodGroup: z.enum(BLOOD_GROUPS).optional(),
    district: z.string().trim().min(2).max(60).optional(),
    upazila: z.string().trim().min(2).max(60).optional(),
    lastDonationDate: z.string().trim().max(20).optional(),
    isAvailable: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });