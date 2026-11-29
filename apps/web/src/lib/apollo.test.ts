import { describe, expect, it } from "vitest";
import { toWebSocketUrl } from "./apollo";

describe("toWebSocketUrl", () => {
  it("converts local HTTP GraphQL URLs to websocket URLs", () => {
    expect(toWebSocketUrl("http://localhost:4000/graphql")).toBe("ws://localhost:4000/graphql");
  });

  it("converts production HTTPS GraphQL URLs to secure websocket URLs", () => {
    expect(toWebSocketUrl("https://api.tablio.example/graphql")).toBe("wss://api.tablio.example/graphql");
  });

  it("converts same-origin GraphQL paths to websocket URLs", () => {
    expect(toWebSocketUrl("/graphql")).toBe("ws://localhost:3000/graphql");
  });
});
