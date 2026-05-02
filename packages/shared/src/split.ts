import { distributeProportional } from "./math.js";
import { Item, ItemShare, MoneyCents } from "./types.js";

export type Subtotals = Record<string, MoneyCents>;

export function computeSubtotals(
  items: Item[],
  shares: ItemShare[],
): Subtotals {
  const byItem = shares.reduce<Record<string, ItemShare[]>>((acc, share) => {
    acc[share.itemId] = acc[share.itemId] || [];
    acc[share.itemId].push(share);
    return acc;
  }, {});

  const subtotals: Subtotals = {};

  items.forEach((item) => {
    const itemShares = byItem[item.id];
    if (!itemShares || itemShares.length === 0) {
      throw new Error(`Item ${item.id} is missing shares`);
    }
    const quantity = item.quantity ?? 1;
    const totalCents = item.unitPriceCents * quantity;
    const weights = itemShares.map((s) => ({ participantId: s.participantId, weight: s.shareWeight }));
    const allocations = distributeProportional(totalCents, weights);
    Object.entries(allocations).forEach(([participantId, amount]) => {
      subtotals[participantId] = (subtotals[participantId] ?? 0) + amount;
    });
  });

  return subtotals;
}
