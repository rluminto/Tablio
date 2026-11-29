import { distributeEven, distributeProportional } from "./math.js";
import {
  Adjustment,
  AdjustmentAllocation,
  MoneyCents,
  ParticipantWeight,
} from "./types.js";
import { Subtotals } from "./split.js";

function allocateForParticipants(
  amountCents: MoneyCents,
  allocation: AdjustmentAllocation,
  participants: ParticipantWeight[],
  subtotals: Subtotals,
): Record<string, number> {
  const participantIds = participants.map((p) => p.participantId);
  switch (allocation) {
    case "EVEN":
      return distributeEven(amountCents, participantIds);
    case "SUBTOTAL": {
      const weights = participantIds.map((id) => ({
        participantId: id,
        weight: Math.max(subtotals[id] ?? 0, 0),
      }));
      return weights.some(({ weight }) => weight > 0)
        ? distributeProportional(amountCents, weights)
        : distributeEven(amountCents, participantIds);
    }
    case "CUSTOM":
      return distributeProportional(amountCents, participants);
    default:
      throw new Error("Unknown allocation");
  }
}

export function applyAdjustments(
  baseSubtotals: Subtotals,
  adjustments: Adjustment[],
  participantIds: string[],
): Subtotals {
  const result: Subtotals = { ...baseSubtotals };
  const participantWeights: ParticipantWeight[] = participantIds.map((id) => ({ participantId: id, weight: 1 }));

  adjustments.forEach((adj) => {
    const amount = adj.type === "DISCOUNT" ? -Math.abs(adj.amountCents) : adj.amountCents;
    const weights = adj.allocation === "CUSTOM" && adj.customShares ? adj.customShares : participantWeights;
    const allocations = allocateForParticipants(amount, adj.allocation, weights, result);
    Object.entries(allocations).forEach(([participantId, value]) => {
      result[participantId] = (result[participantId] ?? 0) + value;
    });
  });

  return result;
}
