import { describe, expect, it } from "vitest";
import { getSecurityHeaders } from "../security-headers.js";

describe("security headers", () => {
  it("sets defensive API headers for every environment", () => {
    expect(getSecurityHeaders({ NODE_ENV: "test" })).toMatchObject({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cache-Control": "no-store",
    });
  });

  it("adds HSTS only in production", () => {
    expect(getSecurityHeaders({ NODE_ENV: "development" })).not.toHaveProperty("Strict-Transport-Security");
    expect(getSecurityHeaders({ NODE_ENV: "production" })).toMatchObject({
      "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
    });
  });
});
