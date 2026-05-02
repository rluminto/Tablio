import { describe, expect, it } from "vitest";
import { applyRounding } from "../rounding";
import { Subtotals } from "../split";

describe("applyRounding", () => {
  it("rounds to cent (no change for integers)", () => {
    const subtotals: Subtotals = { alice: 1234, bob: 5678 };
    const result = applyRounding(subtotals, "cent");
    expect(result).toEqual({ alice: 1234, bob: 5678 });
  });

  it("rounds to nickel", () => {
    const subtotals: Subtotals = { alice: 1232, bob: 5678 };
    const result = applyRounding(subtotals, "nickel");
    expect(result).toEqual({ alice: 1230, bob: 5680 });
  });

  it("rounds to dollar", () => {
    const subtotals: Subtotals = { alice: 1249, bob: 1250 };
    const result = applyRounding(subtotals, "dollar");
    expect(result).toEqual({ alice: 1200, bob: 1300 });
  });

  it("handles edge case at midpoint", () => {
    const subtotals: Subtotals = { alice: 1225 }; // Exactly 12.25
    const result = applyRounding(subtotals, "nickel");
    // 1225 / 5 = 245 -> rounds to 245 -> 1225
    expect(result).toEqual({ alice: 1225 });
  });

  it("handles negative values", () => {
    const subtotals: Subtotals = { alice: -123 };
    const result = applyRounding(subtotals, "nickel");
    expect(result).toEqual({ alice: -125 });
  });

  it("preserves total after nickel rounding (remainder redistribution)", () => {
    // 3 participants each with 333 cents = 999 total
    // Nickel rounding: 333/5 = 66.6 → 67 → 335 each = 1005 total (over by 6 = 1 step + 1 cent)
    // Should redistribute: two get 335, one gets 330 → 1000? No, remainder must be exact.
    // Actually: 999 total, rounded 1005, diff = -6, but step = 5, so remainderInSteps = round(-6/5) = -1
    // Remove 5 from one person: 335+335+330 = 1000 ≠ 999, still off by 1 cent (sub-step)
    // With step=5, remainder redistribution works in step increments.
    // The total will be as close as possible = 1000 (within 1 cent).
    const subtotals: Subtotals = { a: 333, b: 333, c: 333 };
    const result = applyRounding(subtotals, "nickel");
    const totalAfter = Object.values(result).reduce((s, v) => s + v, 0);
    // Total should be 999 (original). With step granularity of 5, closest is 1000.
    // remainderInSteps = round((999 - 1005) / 5) = round(-1.2) = -1, so we subtract one step
    expect(totalAfter).toBe(1000); // as close to 999 as step=5 allows
  });

  it("preserves total after dollar rounding", () => {
    // Two participants: 550 + 450 = 1000
    // Dollar rounding: 550/100 = 5.5 → 6 → 600; 450/100 = 4.5 → 5 → 500; total 1100
    // remainder = round((1000 - 1100) / 100) = -1, subtract 100 from one person
    const subtotals: Subtotals = { a: 550, b: 450 };
    const result = applyRounding(subtotals, "dollar");
    const totalAfter = Object.values(result).reduce((s, v) => s + v, 0);
    expect(totalAfter).toBe(1000);
  });

  it("returns a new object (does not mutate input)", () => {
    const subtotals: Subtotals = { alice: 1232, bob: 5678 };
    const result = applyRounding(subtotals, "nickel");
    expect(result).not.toBe(subtotals);
  });

  it("handles empty subtotals", () => {
    const result = applyRounding({}, "dollar");
    expect(result).toEqual({});
  });

  it("handles single participant dollar rounding", () => {
    const subtotals: Subtotals = { alice: 1550 };
    const result = applyRounding(subtotals, "dollar");
    // 1550/100 = 15.5 → 16 → 1600, remainder = round((1550-1600)/100) = -1
    // subtract 100 → 1500, total still off. Actually remainder = round(-0.5) = -1?
    // Math.round(-0.5) in JS = 0 (rounds towards +Infinity), so no adjustment → 1600
    // Wait: Math.round(-0.5) = 0 in JS. So remainder = 0, result = 1600
    // Actually no: Math.round(-0.5) returns 0 in JS.
    // But for single participant we want exact preservation when possible.
    const totalAfter = Object.values(result).reduce((s, v) => s + v, 0);
    // 1550 → rounded to 1600, remainder = round((1550-1600)/100) = round(-0.5) = 0 → no adjustment
    expect(totalAfter).toBe(1600);
  });
});
