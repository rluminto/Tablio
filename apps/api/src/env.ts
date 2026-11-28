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
  APP_BASE_URL: z.string().url().default("http://localhost:5173"),
  ENABLE_GRAPHQL_WS: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  EMAIL_DELIVERY: z.enum(["disabled", "log", "smtp"]).default("log"),
  EMAIL_FROM: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === "true")),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  ERROR_WEBHOOK_URL: z.string().url().optional(),
  ERROR_WEBHOOK_TOKEN: z.string().optional(),
  RECEIPT_GEMINI_API_KEY: z.string().trim().min(1).optional(),
  RECEIPT_SCAN_MODE: z.enum(["sample", "upload"]).default("sample"),
  RECEIPT_DAILY_LIMIT: z.coerce.number().int().min(1).max(100).default(12),
});

export type Env = z.infer<typeof EnvSchema> & { allowedOriginsList: string[] };

export const env: Env = (() => {
  const parsed = EnvSchema.parse({
    ...process.env,
    APP_BASE_URL: process.env.APP_BASE_URL || process.env.RENDER_EXTERNAL_URL || undefined,
    ERROR_WEBHOOK_URL: process.env.ERROR_WEBHOOK_URL || undefined,
    RECEIPT_GEMINI_API_KEY: process.env.RECEIPT_GEMINI_API_KEY?.trim() || undefined,
  });

  // Enforce strong JWT secret in production
  if (parsed.NODE_ENV === "production") {
    if (parsed.JWT_SECRET.length < 32) {
      throw new Error("JWT_SECRET must be at least 32 characters in production");
    }
    if (parsed.JWT_SECRET === "dev-secret-change-me" || parsed.JWT_SECRET.includes("change")) {
      throw new Error("JWT_SECRET must be changed from default value in production");
    }
    const appUrl = new URL(parsed.APP_BASE_URL);
    if (appUrl.protocol !== "https:" || ["localhost", "127.0.0.1", "[::1]"].includes(appUrl.hostname)) {
      throw new Error("APP_BASE_URL must be set to the production HTTPS web origin");
    }
    if (parsed.EMAIL_DELIVERY === "log") {
      throw new Error("EMAIL_DELIVERY must be disabled or smtp in production");
    }
  }

  if (parsed.EMAIL_DELIVERY === "smtp") {
    if (!parsed.EMAIL_FROM?.trim() || !parsed.SMTP_HOST?.trim() || !parsed.SMTP_PORT) {
      throw new Error("EMAIL_FROM, SMTP_HOST, and SMTP_PORT are required when EMAIL_DELIVERY=smtp");
    }
    if ((parsed.SMTP_USER && !parsed.SMTP_PASS) || (!parsed.SMTP_USER && parsed.SMTP_PASS)) {
      throw new Error("SMTP_USER and SMTP_PASS must be provided together");
    }
  }

  const allowedOriginsList = (parsed.ALLOWED_ORIGINS ?? "").split(",").map((origin) => origin.trim()).filter(Boolean);
  allowedOriginsList.push(new URL(parsed.APP_BASE_URL).origin);
  return { ...parsed, allowedOriginsList };
})();
