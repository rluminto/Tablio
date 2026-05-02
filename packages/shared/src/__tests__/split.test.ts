import { describe, expect, it } from "vitest";
import { computeSubtotals } from "../split";
import { applyAdjustments } from "../adjustments";
import { applyRounding } from "../rounding";
import { optimizeSettlements } from "../settlement";
import { Item, ItemShare, Adjustment } from "../types";

const items: Item[] = [
  { id: "item1", unitPriceCents: 1200, quantity: 1 },
  { id: "item2", unitPriceCents: 600, quantity: 2 },
];

const shares: ItemShare[] = [
  { itemId: "item1", participantId: "alice", shareWeight: 1 },
  { itemId: "item1", participantId: "bob", shareWeight: 1 },
  { itemId: "item2", participantId: "alice", shareWeight: 2 },
  { itemId: "item2", participantId: "bob", shareWeight: 1 },
];

describe("splitting", () => {
  it("computes weighted subtotals with fair rounding per item", () => {
    const subtotals = computeSubtotals(items, shares);
    expect(subtotals).toEqual({ alice: 1400, bob: 1000 });
  });

  it("applies adjustments by subtotal and even", () => {
    const base = computeSubtotals(items, shares);
    const adjustments: Adjustment[] = [
      { type: "TAX", amountCents: 270, allocation: "SUBTOTAL" },
      { type: "DISCOUNT", amountCents: 300, allocation: "EVEN" },
    ];
    const totals = applyAdjustments(base, adjustments, ["alice", "bob"]);
    expect(totals).toEqual({ alice: 1408, bob: 962 });
  });

  it("rounds to nickel increments", () => {
    const rounded = applyRounding({ alice: 1811, bob: 939 }, "nickel");
    expect(rounded).toEqual({ alice: 1810, bob: 940 });
  });
});

describe("settlement optimizer", () => {
  it("minimizes transfers greedily", () => {
    const balances = { alice: -2000, bob: 500, carol: 1500 };
    const transfers = optimizeSettlements(balances);
    expect(transfers).toEqual([
      { fromParticipantId: "alice", toParticipantId: "carol", amountCents: 1500 },
      { fromParticipantId: "alice", toParticipantId: "bob", amountCents: 500 },
    ]);
  });

  it("honors cap per transfer", () => {
    const balances = { alice: -2000, bob: 2000 };
    const transfers = optimizeSettlements(balances, { capPerTransferCents: 1200 });
    expect(transfers).toEqual([
      { fromParticipantId: "alice", toParticipantId: "bob", amountCents: 1200 },
      { fromParticipantId: "alice", toParticipantId: "bob", amountCents: 800 },
    ]);
  });
});
