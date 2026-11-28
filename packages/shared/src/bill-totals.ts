import { applyAdjustments } from "./adjustments.js";
import { applyRounding } from "./rounding.js";
import { computeSubtotals } from "./split.js";
import type { Adjustment, Item, ItemShare } from "./types.js";

export type BillRounding = "CENT" | "NICKEL" | "DOLLAR";

export function computeBillTotals(
  items: Item[],
  shares: ItemShare[],
  adjustments: Adjustment[],
  participantIds: string[],
  rounding: BillRounding,
) {
  const subtotals = computeSubtotals(items, shares);
  const adjusted = applyAdjustments(subtotals, adjustments, participantIds);
  const strategy = rounding === "NICKEL" ? "nickel" : rounding === "DOLLAR" ? "dollar" : "cent";
  return applyRounding(adjusted, strategy);
}
