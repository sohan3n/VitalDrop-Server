import { z } from "zod";

export const BLOOD_GROUPS = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
] as const;

export const DONATION_STATUSES = [
  "pending",
  "inprogress",
  "done",
  "canceled",
] as const;

export const URGENCY_LEVELS = ["standard", "urgent", "critical"] as const;

export const createRequestSchema = z.object({
  recipientName: z.string().trim().min(2, "Recipient name is required").max(100),
  recipientDistrict: z.string().trim().min(2, "Recipient district is required").max(60),
  recipientUpazila: z.string().trim().min(2, "Recipient upazila is required").max(60),
  hospitalName: z.string().trim().min(2, "Hospital name is required").max(150),
  fullAddress: z.string().trim().min(5, "Full address line is required").max(250),
  bloodGroup: z.enum(BLOOD_GROUPS),
  donationDate: z.string().trim().min(4, "Donation date is required"),
  donationTime: z.string().trim().min(2, "Donation time is required"),
  requestMessage: z
    .string()
    .trim()
    .min(10, "Please explain why blood is needed (min 10 characters)")
    .max(2000),
  urgency: z.enum(URGENCY_LEVELS).optional().default("standard"),
  contactPhone: z.string().trim().max(25).optional().default(""),
});

// Re-declare the defaulted fields WITHOUT defaults: `.partial()` alone would
// keep `.default("standard")` / `.default("")`, so every partial edit would
// silently reset urgency and wipe contactPhone in the `$set`.
export const updateRequestSchema = createRequestSchema
  .partial()
  .extend({
    urgency: z.enum(URGENCY_LEVELS).optional(),
    contactPhone: z.string().trim().max(25).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type UpdateRequestInput = z.infer<typeof updateRequestSchema>;

export const updateStatusSchema = z.object({
  status: z.enum(DONATION_STATUSES),
});

export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;