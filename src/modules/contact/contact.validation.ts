import { z } from "zod";

/** Public contact form payload (validated server-side before insert). */
export const contactMessageSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Please enter your name (at least 2 characters)")
    .max(100, "Name must be 100 characters or fewer"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address"),
  phone: z
    .string()
    .trim()
    .max(25, "Phone number must be 25 characters or fewer")
    .optional(),
  message: z
    .string()
    .trim()
    .min(10, "Message must be at least 10 characters")
    .max(2000, "Message must be 2000 characters or fewer"),
});

export type ContactMessageInput = z.infer<typeof contactMessageSchema>;

/** Turns Zod issues into `{ field: ["error", ...] }` for clean 400 responses. */
export function formatFieldErrors(
  error: z.ZodError
): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_";
    (errors[key] ??= []).push(issue.message);
  }
  return errors;
}
