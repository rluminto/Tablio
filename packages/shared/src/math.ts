import { ParticipantWeight } from "./types.js";

export function distributeProportional(
  totalCents: number,
  weights: ParticipantWeight[],
): Record<string, number> {
  if (totalCents === 0) return Object.fromEntries(weights.map((w) => [w.participantId, 0]));
  const positive = weights.filter((w) => w.weight > 0);
  if (positive.length === 0) {
    throw new Error("At least one weight must be positive");
  }
  const totalWeight = positive.reduce((acc, w) => acc + w.weight, 0);
  const allocations = positive.map((w) => {
    const raw = (totalCents * w.weight) / totalWeight;
    const floor = Math.floor(raw);
    const fractional = raw - floor;
    return { id: w.participantId, floor, fractional };
  });
  const sumFloor = allocations.reduce((acc, a) => acc + a.floor, 0);
  let remainder = totalCents - sumFloor;
  allocations.sort((a, b) => {
    if (b.fractional === a.fractional) return a.id.localeCompare(b.id);
    return b.fractional - a.fractional;
  });
  const result: Record<string, number> = {};
  allocations.forEach((a) => {
    const add = remainder > 0 ? 1 : 0;
    result[a.id] = a.floor + add;
    if (remainder > 0) remainder -= 1;
  });
  return result;
}

export function distributeEven(totalCents: number, participantIds: string[]): Record<string, number> {
  const weights = participantIds.map((id) => ({ participantId: id, weight: 1 }));
  return distributeProportional(totalCents, weights);
}
