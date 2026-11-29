import type { Prisma } from "@prisma/client";
import { GraphQLError } from "graphql";
import { computeBillTotals, optimizeSettlements } from "@tablio/shared";
import { billIncludes, nextBillVersion, type BillWithDetails } from "./guards.js";

const maxSettlementCents = 2_147_483_647;

export function assertBillMoney(subtotalCents: number, adjustments: ReadonlyArray<{ type: string; amountCents: number }>) {
  const total = adjustments.reduce(
    (sum, { type, amountCents }) => sum + (type === "DISCOUNT" ? -amountCents : amountCents),
    subtotalCents,
  );
  if (subtotalCents > maxSettlementCents || total > maxSettlementCents) {
    throw new GraphQLError("The bill exceeds the supported total", { extensions: { code: "VALIDATION_ERROR" } });
  }
  if (total < 0) {
    throw new GraphQLError("Discounts cannot exceed the bill total", { extensions: { code: "VALIDATION_ERROR" } });
  }
}

export function billSubtotal(items: ReadonlyArray<{ unitPriceCents: number; quantity: number }>) {
  return items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0);
}

export async function computeAndPersistSettlements(tx: Prisma.TransactionClient, bill: BillWithDetails) {
  if (bill.status === "FINALIZED") return bill.settlements;

  const participantIds = bill.participants.map(({ id }) => id);
  const payerId = bill.payerParticipantId ?? participantIds[0];
  await tx.settlement.deleteMany({ where: { billId: bill.id } });
  if (!payerId || bill.items.length === 0) return [];

  const totals = computeBillTotals(
    bill.items,
    bill.items.flatMap(({ shares }) => shares),
    bill.adjustments,
    participantIds,
    bill.roundingStrategy,
  );
  const total = Object.values(totals).reduce((sum, amount) => sum + amount, 0);
  const balances = Object.fromEntries(participantIds.map((id) => [id, -(totals[id] ?? 0)]));
  balances[payerId] += total;

  const transfers = optimizeSettlements(balances, { preferReceiverId: payerId });
  if (transfers.length === 0) return [];
  await tx.settlement.createMany({
    data: transfers.map((transfer) => ({ ...transfer, billId: bill.id })),
  });
  return tx.settlement.findMany({
    where: { billId: bill.id },
    orderBy: billIncludes.settlements.orderBy,
  });
}

/** Update the bill version and refresh settlements while the caller holds the bill row lock. */
export async function saveBillMoneyEdit(tx: Prisma.TransactionClient, bill: BillWithDetails) {
  await tx.billParticipant.updateMany({
    where: { billId: bill.id, confirmedAt: { not: null } },
    data: { confirmedAt: null },
  });
  const changed = await tx.bill.update({
    where: { id: bill.id },
    data: { updatedAt: nextBillVersion(bill) },
    include: billIncludes,
  });
  if (changed.status === "OPEN") changed.settlements = await computeAndPersistSettlements(tx, changed);
  return changed;
}
