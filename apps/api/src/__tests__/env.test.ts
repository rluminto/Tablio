import { describe, expect, it } from "vitest";
import { parseEnv } from "../env.js";

const production = {
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://localhost/tablio",
  JWT_SECRET: "test-only-production-secret-1234567890",
  RENDER_EXTERNAL_URL: "https://tablio.example/",
  EMAIL_DELIVERY: "disabled",
};

describe("startup configuration", () => {
  it("uses the Render origin and normalizes an explicit HTTPS allowlist", () => {
    const env = parseEnv({ ...production, ALLOWED_ORIGINS: "https://tablio.example/, https://tools.example/" });
    expect(env.APP_BASE_URL).toBe("https://tablio.example");
    expect(env.allowedOriginsList).toEqual(["https://tablio.example", "https://tools.example"]);
  });

  it("accepts localhost origins for development", () => {
    const env = parseEnv({ DATABASE_URL: production.DATABASE_URL, ALLOWED_ORIGINS: "http://localhost:4173" });
    expect(env.allowedOriginsList).toEqual(["http://localhost:5173", "http://localhost:4173"]);
  });

  it.each(["*", "http://tools.example", "https://tools.example/path"])("rejects production CORS entry %s", (entry) => {
    expect(() => parseEnv({ ...production, ALLOWED_ORIGINS: entry })).toThrow("ALLOWED_ORIGINS");
  });

  it("reports invalid keys without including their values", () => {
    expect(() => parseEnv({ ...production, DATABASE_URL: "private invalid value", PORT: "65536" }))
      .toThrow(/^Invalid environment settings: PORT, DATABASE_URL$/);
  });

  it("rejects placeholder JWT secrets and insecure production URLs", () => {
    expect(() => parseEnv({ ...production, JWT_SECRET: "replace-with-a-random-secret-of-at-least-32-characters" }))
      .toThrow("JWT_SECRET");
    expect(() => parseEnv({ ...production, APP_BASE_URL: "http://tablio.example" })).toThrow("APP_BASE_URL");
    expect(() => parseEnv({ ...production, ERROR_WEBHOOK_URL: "http://tools.example/events" })).toThrow("ERROR_WEBHOOK_URL");
  });

  it("requires a tester list, access code, and delivery configuration in staging", () => {
    const staging = { ...production, STAGING_MODE: "true", EMAIL_DELIVERY: "resend" };
    expect(() => parseEnv(staging)).toThrow("STAGING_ALLOWED_EMAILS");
    const tester = { ...staging, STAGING_ALLOWED_EMAILS: "Tester@example.com", STAGING_ACCESS_CODE: "local-test-invite-code" };
    expect(() => parseEnv(tester)).toThrow("RESEND_API_KEY");
    const env = parseEnv({ ...tester, EMAIL_FROM: "staging@example.com", RESEND_API_KEY: "test-key" });
    expect(env.stagingAllowedEmails).toEqual(["tester@example.com"]);
    expect(env.DEMO_ENABLED).toBe(false);
  });
});
