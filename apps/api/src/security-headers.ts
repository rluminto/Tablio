import type { ServerResponse } from "http";
import type { Env } from "./env.js";

const baseSecurityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cache-Control": "no-store",
};

export function getSecurityHeaders(env: Pick<Env, "NODE_ENV">): Record<string, string> {
  if (env.NODE_ENV !== "production") return { ...baseSecurityHeaders };

  return {
    ...baseSecurityHeaders,
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
  };
}

export function applySecurityHeaders(res: ServerResponse, env: Pick<Env, "NODE_ENV">) {
  for (const [name, value] of Object.entries(getSecurityHeaders(env))) {
    res.setHeader(name, value);
  }
}
