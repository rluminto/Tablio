import { GraphQLError } from "graphql";
import {
  applyAdjustments,
  applyRounding,
  computeSubtotals,
  optimizeSettlements,
  RoundingStrategy as SharedRounding,
  AdjustmentType as SharedAdjustmentType,
  AdjustmentAllocation as SharedAdjustmentAllocation,
} from "@tablio/shared";
import { Context } from "../context.js";

export async function computeAndPersistSettlements(billId: string, ctx: Context) {
  const bill = await ctx.prisma.bill.findUnique({
    where: { id: billId },
    include: {
      participants: true,
      items: { include: { shares: true } },
      adjustments: true,
      settlements: true,
    },
  });

  if (!bill) {
    throw new GraphQLError("Bill not found", { extensions: { code: "NOT_FOUND" } });
  }
  if (!bill.participants || bill.participants.length === 0) {
    throw new GraphQLError("Bill has no participants", { extensions: { code: "VALIDATION_ERROR" } });
  }

  const payerId = bill.payerParticipantId ?? bill.participants[0].id;
  const participants = bill.participants as Array<{ id: string }>;
  const participantIds = participants.map((p) => p.id);

  const itemsData = bill.items as Array<{
    id: string;
    unitPriceCents: number;
    quantity: number;
    shares: Array<{ itemId: string; participantId: string; shareWeight: number }>;
  }>;

  const adjustmentsData = bill.adjustments as Array<{
    type: SharedAdjustmentType;
    amountCents: number;
    allocation: SharedAdjustmentAllocation;
  }>;

  const items = itemsData.map((i) => ({
    id: i.id,
    unitPriceCents: i.unitPriceCents,
    quantity: i.quantity,
  }));
  const shares = itemsData.flatMap((i) =>
    i.shares.map((s) => ({
      itemId: s.itemId,
      participantId: s.participantId,
      shareWeight: s.shareWeight,
    })),
  );

  const adjustments = adjustmentsData.map((a) => ({
    type: a.type as SharedAdjustmentType,
    amountCents: a.amountCents,
    allocation: a.allocation as SharedAdjustmentAllocation,
  }));

  const base = computeSubtotals(items, shares);
  const withAdjustments = applyAdjustments(base, adjustments, participantIds);
  const rounding = mapRoundingStrategy(bill.roundingStrategy);
  const rounded = applyRounding(withAdjustments, rounding);

  const total = Object.values(rounded).reduce<number>((acc, v) => acc + v, 0);
  const balances: Record<string, number> = {};
  participantIds.forEach((pid: string) => {
    balances[pid] = -(rounded[pid] ?? 0);
  });
  balances[payerId] = (balances[payerId] ?? 0) + total;

  const transfers = optimizeSettlements(balances, { preferReceiverId: payerId });

  await ctx.prisma.$transaction([
    ctx.prisma.settlement.deleteMany({ where: { billId } }),
    ctx.prisma.settlement.createMany({
      data: transfers.map((t) => ({
        billId,
        fromParticipantId: t.fromParticipantId,
        toParticipantId: t.toParticipantId,
        amountCents: t.amountCents,
      })),
    }),
  ]);

  return ctx.prisma.settlement.findMany({ where: { billId } });
}

function mapRoundingStrategy(strategy: "CENT" | "NICKEL" | "DOLLAR"): SharedRounding {
  switch (strategy) {
    case "NICKEL":
      return "nickel";
    case "DOLLAR":
      return "dollar";
    case "CENT":
    default:
      return "cent";
  }
}
