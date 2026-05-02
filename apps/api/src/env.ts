import { config } from "dotenv";
import { z } from "zod";

config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z
    .string()
    .default("4000")
    .transform((v) => Number(v))
    .pipe(z.number().int().positive()),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  JWT_SECRET: z.string().min(10).default("dev-secret-change-me"),
  ALLOWED_ORIGINS: z.string().optional(),
  S3_BUCKET: z.string().min(1, "S3_BUCKET is required"),
  S3_REGION: z.string().default("us-east-1"),
  S3_ENDPOINT: z.string().optional(),
  S3_PRESIGN_EXPIRES: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : 900))
    .pipe(z.number().int().positive()),
  SQS_QUEUE_URL: z.string().optional(),
});

export type Env = z.infer<typeof EnvSchema> & { allowedOriginsList: string[] };

export const env: Env = (() => {
  const parsed = EnvSchema.parse(process.env);

  // Enforce strong JWT secret in production
  if (parsed.NODE_ENV === "production") {
    if (parsed.JWT_SECRET.length < 32) {
      throw new Error("JWT_SECRET must be at least 32 characters in production");
    }
    if (parsed.JWT_SECRET === "dev-secret-change-me" || parsed.JWT_SECRET.includes("change")) {
      throw new Error("JWT_SECRET must be changed from default value in production");
    }
  }

  const allowedOriginsList = parsed.ALLOWED_ORIGINS ? parsed.ALLOWED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean) : [];
  return { ...parsed, allowedOriginsList };
})();
