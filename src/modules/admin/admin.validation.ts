import { z } from "zod";

export const updateUserStatusSchema = z.object({
  status: z.enum(["active", "blocked"]),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(["donor", "volunteer", "admin"]),
});