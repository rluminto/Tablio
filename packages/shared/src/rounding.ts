import { MoneyCents, RoundingStrategy } from "./types.js";
import { Subtotals } from "./split.js";

function stepForStrategy(strategy: RoundingStrategy): number {
  switch (strategy) {
    case "cent":
      return 1;
    case "nickel":
      return 5;
    case "dollar":
      return 100;
    default:
      return 1;
  }
}

/**
 * Rounds each participant's subtotal to the nearest step (cent/nickel/dollar),
 * then redistributes any remainder so the total is preserved.
 *
 * Uses the largest-remainder method: after rounding, if the total drifts,
 * give +1 step (or -1 step) to the participants whose fractional parts
 * were closest to the rounding boundary.
 */
export function applyRounding(subtotals: Subtotals, strategy: RoundingStrategy): Subtotals {
  const step = stepForStrategy(strategy);

  // For cent rounding, no change is possible — everything is already in cents.
  if (step === 1) {
    return { ...subtotals };
  }

  const originalTotal = Object.values(subtotals).reduce((acc, v) => acc + v, 0);

  // Round each participant and track the fractional error
  const entries = Object.entries(subtotals).map(([id, amount]) => {
    const normalized = amount / step;
    const roundedUnits = Math.round(normalized);
    const roundedAmount = roundedUnits * step;
    // fractional = how much was lost (positive = rounded down, negative = rounded up)
    const fractional = amount - roundedAmount;
    return { id, roundedAmount, fractional };
  });

  const roundedTotal = entries.reduce((acc, e) => acc + e.roundedAmount, 0);
  let remainderInSteps = Math.round((originalTotal - roundedTotal) / step);

  if (remainderInSteps !== 0) {
    if (remainderInSteps > 0) {
      // Total was reduced by rounding — give +step to participants who lost the most
      entries.sort((a, b) => {
        if (b.fractional === a.fractional) return a.id.localeCompare(b.id);
        return b.fractional - a.fractional; // highest fractional loss first
      });
      for (const entry of entries) {
        if (remainderInSteps <= 0) break;
        entry.roundedAmount += step;
        remainderInSteps--;
      }
    } else {
      // Total was increased by rounding — remove -step from participants who gained the most
      entries.sort((a, b) => {
        if (a.fractional === b.fractional) return a.id.localeCompare(b.id);
        return a.fractional - b.fractional; // most negative fractional first (gained most)
      });
      for (const entry of entries) {
        if (remainderInSteps >= 0) break;
        entry.roundedAmount -= step;
        remainderInSteps++;
      }
    }
  }

  const rounded: Subtotals = {};
  for (const entry of entries) {
    rounded[entry.id] = entry.roundedAmount;
  }
  return rounded;
}
