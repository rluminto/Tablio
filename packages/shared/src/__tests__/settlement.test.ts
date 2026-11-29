import { describe, it, expect } from "vitest";
import { optimizeSettlements, type Balances } from "../settlement.js";
import { computeBillTotals } from "../bill-totals.js";
import type { Adjustment } from "../types.js";

describe("optimizeSettlements", () => {
  it("returns empty for balanced ledger", () => {
    const balances: Balances = { A: 0, B: 0 };
    expect(optimizeSettlements(balances)).toEqual([]);
  });

  it("produces a single transfer for two participants", () => {
    // A owes 1000, B is owed 1000
    const balances: Balances = { A: -1000, B: 1000 };
    const result = optimizeSettlements(balances);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      fromParticipantId: "A",
      toParticipantId: "B",
      amountCents: 1000,
    });
  });

  it("minimizes transfers for three participants", () => {
    // A owes 3000, B owes 1000, C is owed 4000
    const balances: Balances = { A: -3000, B: -1000, C: 4000 };
    const result = optimizeSettlements(balances);
    // Two transfers: A→C 3000, B→C 1000
    expect(result).toHaveLength(2);
    const total = result.reduce((s, t) => s + t.amountCents, 0);
    expect(total).toBe(4000);
  });

  it("handles four-way split correctly", () => {
    // A paid 4000 for everyone, each owes 1000
    const balances: Balances = { A: 3000, B: -1000, C: -1000, D: -1000 };
    const result = optimizeSettlements(balances);
    expect(result).toHaveLength(3);
    result.forEach((t) => {
      expect(t.toParticipantId).toBe("A");
      expect(t.amountCents).toBe(1000);
    });
  });

  it("skips near-zero balances (< 0.5 cent)", () => {
    const balances: Balances = { A: 0.3, B: -0.3 };
    expect(optimizeSettlements(balances)).toEqual([]);
  });

  it("respects capPerTransferCents", () => {
    const balances: Balances = { A: -5000, B: 5000 };
    const result = optimizeSettlements(balances, { capPerTransferCents: 2000 });
    // Should split into multiple transfers capped at 2000
    expect(result.length).toBeGreaterThanOrEqual(2);
    result.forEach((t) => {
      expect(t.amountCents).toBeLessThanOrEqual(2000);
    });
    const total = result.reduce((s, t) => s + t.amountCents, 0);
    expect(total).toBe(5000);
  });

  it("uses preferReceiverId to prioritize a creditor", () => {
    // Two creditors: B has 2000, C has 3000.  Prefer B.
    const balances: Balances = { A: -5000, B: 2000, C: 3000 };
    const result = optimizeSettlements(balances, { preferReceiverId: "B" });
    // First transfer should go to B
    expect(result[0].toParticipantId).toBe("B");
  });

  it("handles single-participant (no transfers needed)", () => {
    const balances: Balances = { A: 0 };
    expect(optimizeSettlements(balances)).toEqual([]);
  });

  it.each(["CENT", "NICKEL", "DOLLAR"] as const)("preserves the payable cents and settles all balances with %s rounding", (rounding) => {
    const participants = ["payer", "sam", "jordan"];
    const items = [{ id: "sandwich", unitPriceCents: 899, quantity: 2 }, { id: "tea", unitPriceCents: 395 }];
    const shares = items.flatMap(({ id }) => participants.map((participantId) => ({
      itemId: id, participantId, shareWeight: participantId === "sam" ? 2 : 1,
    })));
    const adjustments: Adjustment[] = [
      { type: "DISCOUNT", amountCents: 45, allocation: "EVEN" },
      { type: "TAX", amountCents: 172, allocation: "SUBTOTAL" },
      { type: "TIP", amountCents: 17, allocation: "EVEN" },
    ];
    const total = 2337;
    const paid = computeBillTotals(items, shares, adjustments, participants, rounding);
    expect(Object.values(paid).reduce((sum, cents) => sum + cents, 0)).toBe(total);
    expect(computeBillTotals([...items].reverse(), [...shares].reverse(), adjustments, [...participants].reverse(), rounding))
      .toEqual(paid);

    const balances: Balances = { payer: total - paid.payer, jordan: -paid.jordan, sam: -paid.sam };
    const transfers = optimizeSettlements(balances);
    for (const { fromParticipantId, toParticipantId, amountCents } of transfers) {
      expect(Number.isInteger(amountCents) && amountCents > 0).toBe(true);
      balances[fromParticipantId] += amountCents;
      balances[toParticipantId] -= amountCents;
    }
    expect(balances).toEqual({ payer: 0, jordan: 0, sam: 0 });
  });
});
