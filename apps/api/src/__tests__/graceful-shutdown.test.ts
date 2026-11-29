import { describe, expect, it, vi } from "vitest";
import { createGracefulShutdown } from "../graceful-shutdown.js";

function createHarness(overrides: Partial<{
  disposeWebSockets: () => Promise<void> | void;
  closeHttpServer: () => Promise<void>;
  disconnectPrisma: () => Promise<void>;
}> = {}) {
  const order: string[] = [];
  const timeoutHandle = { unref: vi.fn() };
  const logger = {
    info: vi.fn(),
    warn: vi.fn(),
  };
  const disposeWebSockets = vi.fn(async () => {
    order.push("websocket");
  });
  const closeHttpServer = vi.fn(async () => {
    order.push("http");
  });
  const disconnectPrisma = vi.fn(async () => {
    order.push("prisma");
  });
  const exit = vi.fn();
  const setTimeoutFn = vi.fn(() => timeoutHandle);
  const clearTimeoutFn = vi.fn();

  const shutdown = createGracefulShutdown({
    logger,
    disposeWebSockets: overrides.disposeWebSockets ?? disposeWebSockets,
    closeHttpServer: overrides.closeHttpServer ?? closeHttpServer,
    disconnectPrisma: overrides.disconnectPrisma ?? disconnectPrisma,
    exit,
    setTimeoutFn,
    clearTimeoutFn,
    timeoutMs: 250,
  });

  return {
    clearTimeoutFn,
    closeHttpServer,
    disconnectPrisma,
    disposeWebSockets,
    exit,
    logger,
    order,
    setTimeoutFn,
    shutdown,
    timeoutHandle,
  };
}

describe("createGracefulShutdown", () => {
  it("disposes websocket, HTTP, and database resources before exiting", async () => {
    const harness = createHarness();

    await harness.shutdown("SIGTERM");

    expect(harness.order).toEqual(["websocket", "http", "prisma"]);
    expect(harness.timeoutHandle.unref).toHaveBeenCalledTimes(1);
    expect(harness.clearTimeoutFn).toHaveBeenCalledWith(harness.timeoutHandle);
    expect(harness.exit).toHaveBeenCalledWith(0);
  });

  it("continues cleanup and exits non-zero when one resource fails", async () => {
    const order: string[] = [];
    const harness = createHarness({
      disposeWebSockets: async () => {
        order.push("websocket");
        throw new Error("socket cleanup failed");
      },
      closeHttpServer: async () => {
        order.push("http");
      },
      disconnectPrisma: async () => {
        order.push("prisma");
      },
    });

    await harness.shutdown("SIGTERM");

    expect(order).toEqual(["websocket", "http", "prisma"]);
    expect(harness.logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ stack: expect.any(String) }),
      "socket cleanup failed",
    );
    expect(harness.exit).toHaveBeenCalledWith(1);
  });

  it("ignores duplicate shutdown signals after cleanup starts", async () => {
    const harness = createHarness();

    await harness.shutdown("SIGTERM");
    await harness.shutdown("SIGINT");

    expect(harness.disposeWebSockets).toHaveBeenCalledTimes(1);
    expect(harness.closeHttpServer).toHaveBeenCalledTimes(1);
    expect(harness.disconnectPrisma).toHaveBeenCalledTimes(1);
    expect(harness.logger.warn).toHaveBeenCalledWith(
      { signal: "SIGINT" },
      "Shutdown already in progress",
    );
  });
});
