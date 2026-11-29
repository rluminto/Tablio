import { RoundingStrategy } from "./types.js";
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

/** Allocates whole rounding steps first, with any final partial step preserving the bill total. */
export function applyRounding(subtotals: Subtotals, strategy: RoundingStrategy): Subtotals {
  const step = stepForStrategy(strategy);

  if (step === 1) return { ...subtotals };
  const entries = Object.entries(subtotals).map(([id, amount]) => {
    const rounded = Math.floor(amount / step) * step;
    return { id, rounded, remainder: amount - rounded };
  });
  let remainder = entries.reduce((sum, entry) => sum + entry.remainder, 0);
  entries.sort((a, b) => b.remainder - a.remainder || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return Object.fromEntries(entries.map(({ id, rounded }) => {
    const extra = Math.min(step, remainder);
    remainder -= extra;
    return [id, rounded + extra];
  }));
}
