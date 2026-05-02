import { describe, expect, it } from "vitest";
import { applyAdjustments } from "../adjustments";
import { Adjustment } from "../types";
import { Subtotals } from "../split";

describe("applyAdjustments", () => {
  const baseSubtotals: Subtotals = { alice: 1000, bob: 500 };

  it("applies TAX with EVEN allocation", () => {
    const adjustments: Adjustment[] = [
      { type: "TAX", amountCents: 100, allocation: "EVEN" },
    ];
    const result = applyAdjustments(baseSubtotals, adjustments, ["alice", "bob"]);
    expect(result).toEqual({ alice: 1050, bob: 550 });
  });

  it("applies TAX with SUBTOTAL allocation", () => {
    const adjustments: Adjustment[] = [
      { type: "TAX", amountCents: 150, allocation: "SUBTOTAL" },
    ];
    const result = applyAdjustments(baseSubtotals, adjustments, ["alice", "bob"]);
    // Alice: 1000/1500 = 2/3 of 150 = 100; Bob: 500/1500 = 1/3 of 150 = 50
    expect(result).toEqual({ alice: 1100, bob: 550 });
  });

  it("applies DISCOUNT as negative", () => {
    const adjustments: Adjustment[] = [
      { type: "DISCOUNT", amountCents: 100, allocation: "EVEN" },
    ];
    const result = applyAdjustments(baseSubtotals, adjustments, ["alice", "bob"]);
    expect(result).toEqual({ alice: 950, bob: 450 });
  });

  it("applies TIP correctly", () => {
    const adjustments: Adjustment[] = [
      { type: "TIP", amountCents: 300, allocation: "SUBTOTAL" },
    ];
    const result = applyAdjustments(baseSubtotals, adjustments, ["alice", "bob"]);
    // Alice: 1000/1500 = 200; Bob: 500/1500 = 100
    expect(result).toEqual({ alice: 1200, bob: 600 });
  });

  it("applies multiple adjustments in order", () => {
    const adjustments: Adjustment[] = [
      { type: "TAX", amountCents: 150, allocation: "SUBTOTAL" },
      { type: "DISCOUNT", amountCents: 100, allocation: "EVEN" },
    ];
    const result = applyAdjustments(baseSubtotals, adjustments, ["alice", "bob"]);
    // After tax: alice=1100, bob=550
    // After discount: alice=1050, bob=500
    expect(result).toEqual({ alice: 1050, bob: 500 });
  });

  it("handles empty adjustments", () => {
    const result = applyAdjustments(baseSubtotals, [], ["alice", "bob"]);
    expect(result).toEqual({ alice: 1000, bob: 500 });
  });
});
