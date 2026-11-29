import { config } from "dotenv";
import { z } from "zod";

config();

function httpOrigin(value: string, production: boolean) {
  try {
    const url = new URL(value);
    const isHttp = url.protocol === "https:" || (!production && url.protocol === "http:");
    if (!isHttp || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    if (production && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z
    .string()
    .default("4000")
    .transform((v) => Number(v))
    .pipe(z.number().int().min(1).max(65_535)),
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
  JWT_SECRET: z.string().min(10).default("dev-secret-change-me"),
  ALLOWED_ORIGINS: z.string().optional(),
  APP_BASE_URL: z.string().url().default("http://localhost:5173"),
  ENABLE_GRAPHQL_WS: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
  EMAIL_DELIVERY: z.enum(["disabled", "log", "smtp", "resend"]).default("log"),
  EMAIL_FROM: z.string().optional(),
  RESEND_API_KEY: z.string().trim().min(1).optional(),
  STAGING_MODE: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  STAGING_ALLOWED_EMAILS: z.string().optional(),
  STAGING_ACCESS_CODE: z.string().optional(),
  DEMO_ENABLED: z.enum(["true", "false"]).default("true").transform((value) => value === "true"),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65_535).optional(),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === "true")),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  ERROR_WEBHOOK_URL: z.url({ protocol: /^https?$/ }).optional(),
  ERROR_WEBHOOK_TOKEN: z.string().optional(),
  RECEIPT_GEMINI_API_KEY: z.string().trim().min(1).optional(),
  RECEIPT_SCAN_MODE: z.enum(["sample", "upload"]).default("sample"),
  RECEIPT_DAILY_LIMIT: z.coerce.number().int().min(1).max(100).default(12),
});

export type Env = z.infer<typeof EnvSchema> & { allowedOriginsList: string[]; stagingAllowedEmails: string[] };

export function parseEnv(input: NodeJS.ProcessEnv): Env {
  const result = EnvSchema.safeParse({
    ...input,
    APP_BASE_URL: input.APP_BASE_URL || input.RENDER_EXTERNAL_URL || undefined,
    ERROR_WEBHOOK_URL: input.ERROR_WEBHOOK_URL || undefined,
    RECEIPT_GEMINI_API_KEY: input.RECEIPT_GEMINI_API_KEY?.trim() || undefined,
  });
  if (!result.success) {
    const keys = [...new Set(result.error.issues.map(({ path }) => path.join(".")))];
    throw new Error(`Invalid environment settings: ${keys.join(", ")}`);
  }
  const parsed = result.data;
  const stagingAllowedEmails = [...new Set((parsed.STAGING_ALLOWED_EMAILS ?? "")
    .split(",").map((email) => email.trim().toLowerCase()).filter(Boolean))];
  if (parsed.STAGING_MODE) {
    if (!stagingAllowedEmails.length || !stagingAllowedEmails.every((email) => z.email().safeParse(email).success)) {
      throw new Error("STAGING_ALLOWED_EMAILS must contain valid tester email addresses");
    }
    if (!parsed.STAGING_ACCESS_CODE || parsed.STAGING_ACCESS_CODE.length < 16) {
      throw new Error("STAGING_ACCESS_CODE must be at least 16 characters");
    }
    if (parsed.EMAIL_DELIVERY === "disabled" || parsed.ENABLE_GRAPHQL_WS) {
      throw new Error("Staging requires account email delivery and GraphQL WebSockets disabled");
    }
  }
  const production = parsed.NODE_ENV === "production";
  const origin = httpOrigin(parsed.APP_BASE_URL, production);
  if (!origin) throw new Error("APP_BASE_URL must be an HTTP origin, with public HTTPS required in production");

  if (production) {
    if (parsed.JWT_SECRET.length < 32) {
      throw new Error("JWT_SECRET must be at least 32 characters in production");
    }
    if (/^(dev-secret|replace-with-|change[-_]me)/i.test(parsed.JWT_SECRET) || new Set(parsed.JWT_SECRET).size === 1) {
      throw new Error("JWT_SECRET must be a randomly generated value in production");
    }
    if (parsed.EMAIL_DELIVERY === "log") {
      throw new Error("EMAIL_DELIVERY cannot be log in production");
    }
    if (parsed.ERROR_WEBHOOK_URL && new URL(parsed.ERROR_WEBHOOK_URL).protocol !== "https:") {
      throw new Error("ERROR_WEBHOOK_URL must use HTTPS in production");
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
  if (parsed.EMAIL_DELIVERY === "resend" && (!parsed.EMAIL_FROM?.trim() || !parsed.RESEND_API_KEY)) {
    throw new Error("EMAIL_FROM and RESEND_API_KEY are required when EMAIL_DELIVERY=resend");
  }

  const allowedOriginsList = new Set([origin]);
  for (const entry of (parsed.ALLOWED_ORIGINS ?? "").split(",").map((value) => value.trim()).filter(Boolean)) {
    const allowedOrigin = httpOrigin(entry, production);
    if (!allowedOrigin) throw new Error("ALLOWED_ORIGINS must contain explicit HTTP origins, with HTTPS required in production");
    allowedOriginsList.add(allowedOrigin);
  }
  return { ...parsed, DEMO_ENABLED: parsed.DEMO_ENABLED && !parsed.STAGING_MODE, APP_BASE_URL: origin, allowedOriginsList: [...allowedOriginsList], stagingAllowedEmails };
}

export const env = parseEnv(process.env);
