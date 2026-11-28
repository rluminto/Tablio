import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildErrorTelemetryPayload,
  forwardErrorTelemetry,
  type ErrorTelemetryPayload,
} from "../error-telemetry.js";
import { logger } from "../logger.js";

const payload: ErrorTelemetryPayload = {
  event: "server_error",
  message: "Unexpected failure",
  environment: "test",
  service: "tablio-api",
  timestamp: "2026-08-25T12:00:00.000Z",
  path: ["mutation", "createBill"],
  stack: "Error: Unexpected failure",
};

describe("error telemetry", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("builds timestamped service payloads", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-25T12:00:00.000Z"));

    expect(
      buildErrorTelemetryPayload(
        { NODE_ENV: "production" },
        {
          event: "client_error",
          message: "Render failed",
          userId: "user-1",
          url: "https://tablio.example/bill/1",
        },
      ),
    ).toEqual({
      event: "client_error",
      message: "Render failed",
      environment: "production",
      service: "tablio-api",
      timestamp: "2026-08-25T12:00:00.000Z",
      userId: "user-1",
      url: "https://tablio.example/bill/1",
    });

    vi.useRealTimers();
  });

  it("does nothing when no webhook URL is configured", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    expect(forwardErrorTelemetry({ NODE_ENV: "test" }, payload)).toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("forwards structured errors with bearer auth when configured", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true } as Response);

    await forwardErrorTelemetry(
      {
        NODE_ENV: "test",
        ERROR_WEBHOOK_URL: "https://errors.example/events",
        ERROR_WEBHOOK_TOKEN: "secret-token",
      },
      payload,
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://errors.example/events");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      "Content-Type": "application/json",
      Authorization: "Bearer secret-token",
    });
    expect(JSON.parse(init.body as string)).toEqual(payload);
  });

  it("logs and swallows webhook forwarding failures", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: false, status: 502 } as Response);
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => undefined);

    await expect(
      forwardErrorTelemetry(
        {
          NODE_ENV: "test",
          ERROR_WEBHOOK_URL: "https://errors.example/events",
        },
        payload,
      ),
    ).resolves.toBeUndefined();

    expect(warnSpy).toHaveBeenCalledWith(
      expect.objectContaining({ event: "error_telemetry_forward_failed" }),
      "Error telemetry webhook returned 502",
    );
  });
});
