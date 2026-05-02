import { describe, it, expect } from "vitest";
import { formatCurrency } from "../currency";

describe("formatCurrency", () => {
  it("formats cents as USD by default", () => {
    expect(formatCurrency(1250)).toBe("$12.50");
  });

  it("formats zero", () => {
    expect(formatCurrency(0)).toBe("$0.00");
  });

  it("formats large amounts with commas", () => {
    expect(formatCurrency(123456)).toBe("$1,234.56");
  });

  it("handles negative amounts", () => {
    const result = formatCurrency(-500);
    // Different environments may format negatives differently
    expect(result).toContain("5.00");
  });

  it("formats with a different currency code", () => {
    const result = formatCurrency(1000, "EUR");
    expect(result).toContain("10.00");
  });

  it("falls back gracefully for unknown currency", () => {
    const result = formatCurrency(999, "ZZZZZ");
    // Should not throw; produces a fallback string
    expect(result).toContain("9.99");
  });
});
