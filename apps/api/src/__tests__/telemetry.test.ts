import { describe, expect, it, vi } from "vitest";
import { createYoga } from "graphql-yoga";
import { forwardErrorTelemetry } from "../error-telemetry.js";
import { schema } from "../schema.js";
import { Context } from "../context.js";
import { logger } from "../logger.js";

vi.mock("../error-telemetry.js", async () => {
  const actual = await vi.importActual<typeof import("../error-telemetry.js")>("../error-telemetry.js");
  return {
    ...actual,
    forwardErrorTelemetry: vi.fn(),
  };
});

describe("client telemetry", () => {
  it("accepts client error reports without touching the database", async () => {
    const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => undefined);
    const yoga = createYoga<Context>({
      schema,
      context: () =>
        ({
          env: {
            NODE_ENV: "test",
          },
          prisma: {},
          loaders: {},
          user: { id: "user-1", email: "newgrad@example.com", name: "New Grad" },
        }) as Context,
      maskedErrors: false,
    });

    const response = await yoga.fetch("http://localhost:4000/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: `
          mutation ReportClientError($input: ClientErrorInput!) {
            reportClientError(input: $input)
          }
        `,
        variables: {
          input: {
            message: "Render failed",
            stack: "Error: Render failed",
            componentStack: "at BillDetailPage",
            url: "https://tablio.example/bills/bill-1",
            userAgent: "vitest",
            source: "react-error-boundary",
          },
        },
      }),
    });

    const body = (await response.json()) as { data?: { reportClientError?: boolean }; errors?: unknown[] };

    expect(body.errors).toBeUndefined();
    expect(body.data?.reportClientError).toBe(true);
    expect(errorSpy).toHaveBeenCalledTimes(1);

    const fields = errorSpy.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(fields).toMatchObject({
      event: "client_error",
      environment: "test",
      service: "tablio-api",
      userId: "user-1",
      userEmail: "newgrad@example.com",
      source: "react-error-boundary",
      url: "https://tablio.example/bills/bill-1",
    });
    expect(forwardErrorTelemetry).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ event: "client_error", message: "Render failed" }),
    );

    errorSpy.mockRestore();
  });
});
