import { describe, expect, it } from "vitest";
import { localApiUrl, resolveWebEnv, sameOriginApiUrl } from "./env";

describe("resolveWebEnv", () => {
  it("uses the local API fallback outside production", () => {
    expect(resolveWebEnv({}).apiUrl).toBe(localApiUrl);
  });

  it("uses same-origin fallback in production instead of localhost", () => {
    const env = resolveWebEnv({ PROD: true });

    expect(env.apiUrl).toBe(sameOriginApiUrl);
    expect(env.warnings).toEqual([]);
  });

  it("warns when production is pointed at localhost", () => {
    const env = resolveWebEnv({
      PROD: true,
      VITE_API_URL: "http://localhost:4000/graphql",
    });

    expect(env.apiUrl).toBe("http://localhost:4000/graphql");
    expect(env.warnings.join(" ")).toContain("localhost in production");
  });

  it("enables WebSocket transport only when requested", () => {
    expect(resolveWebEnv({}).enableGraphqlWs).toBe(false);
    expect(resolveWebEnv({ VITE_ENABLE_GRAPHQL_WS: "true" }).enableGraphqlWs).toBe(true);
  });
});
