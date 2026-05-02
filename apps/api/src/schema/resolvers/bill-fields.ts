import type { Context } from "../../context.js";
import { computeSubtotals, applyAdjustments, applyRounding, RoundingStrategy } from "@tablio/shared";

function mapRoundingStrategy(strategy: string): RoundingStrategy {
  switch (strategy) {
    case "NICKEL": return "nickel";
    case "DOLLAR": return "dollar";
    default: return "cent";
  }
}

export const billFieldResolvers = {
  Bill: {
    items: (parent: any, _args: unknown, ctx: Context) =>
      parent.items ?? ctx.prisma.item.findMany({ where: { billId: parent.id } }),
    participants: (parent: any, _args: unknown, ctx: Context) =>
      parent.participants ?? ctx.prisma.billParticipant.findMany({ where: { billId: parent.id } }),
    adjustments: (parent: any, _args: unknown, ctx: Context) =>
      parent.adjustments ?? ctx.prisma.adjustment.findMany({ where: { billId: parent.id } }),
    settlements: (parent: any, _args: unknown, ctx: Context) =>
      parent.settlements ?? ctx.prisma.settlement.findMany({ where: { billId: parent.id } }),
    myShareCents: async (parent: any, _args: unknown, ctx: Context) => {
      // Calculate share for current user, returns null if user is not in the bill.
      if (!ctx.user) return null;
      
      const participants = parent.participants ?? await ctx.prisma.billParticipant.findMany({ where: { billId: parent.id } });
      const myParticipant = participants.find((p: any) => p.userId === ctx.user?.id);
      if (!myParticipant) return null;

      const items = parent.items ?? await ctx.prisma.item.findMany({ where: { billId: parent.id } });
      const shares = items.length ? await ctx.prisma.itemShare.findMany({ where: { itemId: { in: items.map((i: any) => i.id) } } }) : [];
      const adjustments = parent.adjustments ?? await ctx.prisma.adjustment.findMany({ where: { billId: parent.id } });

      const base = computeSubtotals(items, shares);
      const withAdjustments = applyAdjustments(
        base, 
        adjustments.map((a: any) => ({ type: a.type, amountCents: a.amountCents, allocation: a.allocation })), 
        participants.map((p: any) => p.id)
      );
      const rounded = applyRounding(withAdjustments, mapRoundingStrategy(parent.roundingStrategy));

      return Math.max(0, rounded[myParticipant.id] ?? 0);
    }
  },
  Item: {
    shares: (parent: any, _args: unknown, ctx: Context) =>
      parent.shares ?? ctx.prisma.itemShare.findMany({ where: { itemId: parent.id } }),
  },
  ItemShare: {
    participant: (parent: any, _args: unknown, ctx: Context) =>
      ctx.loaders.billParticipant.load(parent.participantId),
  },
  Settlement: {
    from: (parent: any, _args: unknown, ctx: Context) =>
      ctx.loaders.billParticipant.load(parent.fromParticipantId),
    to: (parent: any, _args: unknown, ctx: Context) =>
      ctx.loaders.billParticipant.load(parent.toParticipantId),
  },
};
