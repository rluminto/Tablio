import { ParticipantWeight } from "./types.js";

export function distributeProportional(
  totalCents: number,
  weights: ParticipantWeight[],
): Record<string, number> {
  if (!Number.isSafeInteger(totalCents)) throw new Error("Total must be a safe integer number of cents");
  if (totalCents === 0) return Object.fromEntries(weights.map((w) => [w.participantId, 0]));
  const positive = weights.filter((w) => Number.isFinite(w.weight) && w.weight > 0);
  if (positive.length === 0) {
    throw new Error("At least one weight must be positive");
  }
  // Put decimal weights on a common integer scale so exact ties stay exact.
  const weightsWithScale = positive.map(({ participantId, weight }) => {
    const [mantissa, exponent = "0"] = weight.toString().split("e");
    const [integer, fraction = ""] = mantissa.split(".");
    return { participantId, weight: BigInt(integer + fraction), exponent: Number(exponent) - fraction.length };
  });
  const commonExponent = weightsWithScale.reduce((min, { exponent }) => Math.min(min, exponent), 0);
  const combined = new Map<string, bigint>();
  for (const { participantId, weight, exponent } of weightsWithScale) {
    const scaled = weight * 10n ** BigInt(exponent - commonExponent);
    combined.set(participantId, (combined.get(participantId) ?? 0n) + scaled);
  }
  const total = BigInt(totalCents);
  const totalWeight = [...combined.values()].reduce((sum, weight) => sum + weight, 0n);
  const allocations = [...combined].map(([id, weight]) => {
    const scaled = total * weight;
    const quotient = scaled / totalWeight;
    const remainder = scaled % totalWeight;
    return remainder < 0n
      ? { id, floor: quotient - 1n, remainder: remainder + totalWeight }
      : { id, floor: quotient, remainder };
  });
  const leftover = Number(total - allocations.reduce((sum, allocation) => sum + allocation.floor, 0n));
  allocations.sort((a, b) => {
    if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return Object.fromEntries(allocations.map(({ id, floor }, index) => [
    id, Number(floor + (index < leftover ? 1n : 0n)),
  ]));
}

export function distributeEven(totalCents: number, participantIds: string[]): Record<string, number> {
  const weights = participantIds.map((id) => ({ participantId: id, weight: 1 }));
  return distributeProportional(totalCents, weights);
}
