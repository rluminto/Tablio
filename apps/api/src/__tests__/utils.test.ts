import { describe, it, expect } from "vitest";
import { assertNonEmptyShares } from "../schema/utils.js";

describe("assertNonEmptyShares", () => {
  it("does not throw for valid shares", () => {
    expect(() => assertNonEmptyShares([{ shareWeight: 1 }])).not.toThrow();
  });

  it("throws for empty array", () => {
    expect(() => assertNonEmptyShares([])).toThrow("at least one participant");
  });

  it("throws for null", () => {
    expect(() => assertNonEmptyShares(null)).toThrow("at least one participant");
  });

  it("throws for undefined", () => {
    expect(() => assertNonEmptyShares(undefined)).toThrow("at least one participant");
  });
});
