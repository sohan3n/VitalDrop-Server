import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(5000),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  DB_NAME: z.string().min(1).default("vitaldrop"),
  // Single URL or comma-separated list (production + preview + local origins).
  CLIENT_URL: z.string().min(1, "CLIENT_URL is required"),
  // Optional override — defaults to `${CLIENT_URL}/api/auth/jwks`
  JWKS_URL: z.string().url("JWKS_URL must be a valid URL").optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const stripTrailingSlashes = (value: string) => value.replace(/\/+$/, "");

/**
 * `CLIENT_URL` may be a single origin or a comma-separated list, e.g.
 * `https://vitaldrop.vercel.app,http://localhost:3000`.
 * Every entry is trimmed and stripped of trailing slashes; empties dropped.
 */
const CLIENT_ORIGINS = parsed.data.CLIENT_URL.split(",")
  .map((origin) => stripTrailingSlashes(origin.trim()))
  .filter((origin) => origin.length > 0);

const CLIENT_URL = CLIENT_ORIGINS[0];

export const env = {
  ...parsed.data,
  /** Primary client origin (first entry). */
  CLIENT_URL,
  /** Every allowed browser origin, normalized. */
  CLIENT_ORIGINS,
  // Better Auth (client) exposes the public JWKS endpoint used to verify Bearer JWTs.
  JWKS_URL: parsed.data.JWKS_URL
    ? stripTrailingSlashes(parsed.data.JWKS_URL)
    : `${CLIENT_URL}/api/auth/jwks`,
};
