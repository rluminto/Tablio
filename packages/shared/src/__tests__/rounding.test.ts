import { describe, expect, it } from "vitest";
import { applyRounding } from "../rounding";

describe("applyRounding", () => {
  it("preserves cent allocations", () => {
    expect(applyRounding({ alice: 1234, bob: 5678 }, "cent")).toEqual({ alice: 1234, bob: 5678 });
  });

  it("rounds to nickels when the total permits", () => {
    expect(applyRounding({ alice: 1232, bob: 5678 }, "nickel")).toEqual({ alice: 1230, bob: 5680 });
  });

  it("keeps the final partial rounding step in a dollar split", () => {
    expect(applyRounding({ alice: 1249, bob: 1250 }, "dollar")).toEqual({ alice: 1200, bob: 1299 });
  });

  it("conserves cents and breaks ties by ID regardless of input order", () => {
    const rounded = applyRounding({ c: 333, b: 333, a: 333 }, "nickel");
    expect(rounded).toEqual({ a: 335, b: 334, c: 330 });
    expect(Object.values(rounded).reduce((total, cents) => total + cents, 0)).toBe(999);
    expect(applyRounding({ a: 333, b: 333, c: 333 }, "nickel")).toEqual(rounded);
  });

  it("rounds to dollars when the total permits", () => {
    expect(applyRounding({ a: 550, b: 450 }, "dollar")).toEqual({ a: 600, b: 400 });
  });

  it("keeps a sole participant's exact balance, including credits", () => {
    expect(applyRounding({ alice: -123 }, "nickel")).toEqual({ alice: -123 });
    expect(applyRounding({ alice: 1550 }, "dollar")).toEqual({ alice: 1550 });
  });

  it("returns a new object without changing the input", () => {
    const subtotals = { alice: 1232, bob: 5678 };
    expect(applyRounding(subtotals, "nickel")).not.toBe(subtotals);
    expect(subtotals).toEqual({ alice: 1232, bob: 5678 });
  });

  it("handles empty subtotals", () => {
    expect(applyRounding({}, "dollar")).toEqual({});
  });
});
