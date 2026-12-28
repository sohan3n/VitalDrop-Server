import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(5000),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  DB_NAME: z.string().min(1).default("vitaldrop"),
  CLIENT_URL: z.string().url("CLIENT_URL must be a valid URL"),
  // Optional override — defaults to `${CLIENT_URL}/api/auth/jwks`
  JWKS_URL: z.string().url("JWKS_URL must be a valid URL").optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const stripTrailingSlashes = (value: string) => value.replace(/\/+$/, "");

const CLIENT_URL = stripTrailingSlashes(parsed.data.CLIENT_URL);

export const env = {
  ...parsed.data,
  CLIENT_URL,
  // Better Auth (client) exposes the public JWKS endpoint used to verify Bearer JWTs.
  JWKS_URL: parsed.data.JWKS_URL
    ? stripTrailingSlashes(parsed.data.JWKS_URL)
    : `${CLIENT_URL}/api/auth/jwks`,
};
