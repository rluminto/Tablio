import { afterEach, describe, expect, it, vi } from "vitest";
import { reportClientError } from "./error-reporting";

describe("reportClientError", () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("sends a sanitized client error report with the auth token", async () => {
    window.localStorage.setItem("tablio.token", "test-token");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true } as Response);

    await reportClientError(new Error("Boom"), {
      componentStack: "at TestComponent",
      source: "react-error-boundary",
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as {
      query: string;
      variables: { input: Record<string, string> };
    };

    expect(url).toBe("http://localhost:4000/graphql");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      "Content-Type": "application/json",
      Authorization: "Bearer test-token",
    });
    expect(body.query).toContain("reportClientError");
    expect(body.variables.input).toMatchObject({
      message: "Boom",
      componentStack: "at TestComponent",
      source: "react-error-boundary",
    });
    expect(body.variables.input.url).toContain("http://localhost");
    expect(body.variables.input.userAgent).toBeTruthy();
  });

  it("swallows reporting failures so recovery UI can still render", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network down"));

    await expect(reportClientError("Plain failure")).resolves.toBeUndefined();
  });
});
