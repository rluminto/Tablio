import type { ErrorInfo } from "react";
import { getAuthToken } from "./auth";
import { env } from "./env";

const REPORT_CLIENT_ERROR_MUTATION = `
  mutation ReportClientError($input: ClientErrorInput!) {
    reportClientError(input: $input)
  }
`;

function truncate(value: string | null | undefined, maxLength: number) {
  if (!value) return undefined;
  return value.slice(0, maxLength);
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Unknown client error";
}

function getErrorStack(error: unknown) {
  return error instanceof Error ? error.stack : undefined;
}

export function reportClientError(
  error: unknown,
  options: { componentStack?: ErrorInfo["componentStack"]; source?: string } = {},
) {
  if (typeof window === "undefined") return undefined;

  const token = getAuthToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  return fetch(env.apiUrl, {
    method: "POST",
    headers,
    keepalive: true,
    body: JSON.stringify({
      query: REPORT_CLIENT_ERROR_MUTATION,
      variables: {
        input: {
          message: truncate(getErrorMessage(error), 500) || "Unknown client error",
          stack: truncate(getErrorStack(error), 8_000),
          componentStack: truncate(options.componentStack, 8_000),
          url: truncate(window.location.href, 2_000),
          userAgent: truncate(window.navigator.userAgent, 500),
          source: truncate(options.source ?? "react-error-boundary", 100),
        },
      },
    }),
  }).catch(() => undefined);
}

export function installGlobalErrorReporting() {
  if (typeof window === "undefined") return () => undefined;

  const handleError = (event: ErrorEvent) => {
    reportClientError(event.error ?? event.message, { source: "window.error" });
  };
  const handleRejection = (event: PromiseRejectionEvent) => {
    reportClientError(event.reason, { source: "unhandledrejection" });
  };

  window.addEventListener("error", handleError);
  window.addEventListener("unhandledrejection", handleRejection);

  return () => {
    window.removeEventListener("error", handleError);
    window.removeEventListener("unhandledrejection", handleRejection);
  };
}
