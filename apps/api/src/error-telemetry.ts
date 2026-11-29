import type { Env } from "./env.js";
import { logger } from "./logger.js";

export type ErrorTelemetryPayload = {
  event: "client_error" | "server_error";
  message: string;
  environment: Env["NODE_ENV"];
  service: "tablio-api";
  timestamp: string;
  userId?: string | null;
  userEmail?: string | null;
  source?: string;
  path?: readonly (string | number)[] | string;
  url?: string;
  userAgent?: string;
  stack?: string;
  componentStack?: string;
};

type ForwardingEnv = Pick<Env, "ERROR_WEBHOOK_URL" | "ERROR_WEBHOOK_TOKEN" | "NODE_ENV">;

export function buildErrorTelemetryPayload(
  env: Pick<Env, "NODE_ENV">,
  payload: Omit<ErrorTelemetryPayload, "environment" | "service" | "timestamp">,
): ErrorTelemetryPayload {
  return {
    ...payload,
    environment: env.NODE_ENV,
    service: "tablio-api",
    timestamp: new Date().toISOString(),
  };
}

export function forwardErrorTelemetry(env: ForwardingEnv, payload: ErrorTelemetryPayload) {
  if (!env.ERROR_WEBHOOK_URL) return undefined;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2_500);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (env.ERROR_WEBHOOK_TOKEN) headers.Authorization = `Bearer ${env.ERROR_WEBHOOK_TOKEN}`;

  return fetch(env.ERROR_WEBHOOK_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: controller.signal,
  })
    .then((response) => {
      if (!response.ok) {
        throw new Error(`Error telemetry webhook returned ${response.status}`);
      }
    })
    .catch((error) => {
      logger.warn(
        {
          event: "error_telemetry_forward_failed",
          stack: error instanceof Error ? error.stack : undefined,
        },
        error instanceof Error ? error.message : "Failed to forward error telemetry",
      );
    })
    .finally(() => clearTimeout(timeout));
}
