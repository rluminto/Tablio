import type { Context } from "../../context.js";
import type {
  Adjustment as PrismaAdjustment,
  Bill,
  BillParticipant,
  Item as PrismaItem,
  ItemShare,
  Settlement,
} from "@prisma/client";
import { computeBillTotals } from "@tablio/shared";
import { billIncludes } from "../guards.js";

type BillParent = Bill & {
  items?: ItemParent[];
  participants?: BillParticipant[];
  adjustments?: PrismaAdjustment[];
  settlements?: Settlement[];
};

type ItemParent = PrismaItem & {
  shares?: ItemShare[];
};

export const billFieldResolvers = {
  Bill: {
    totalCents: async (parent: BillParent, _args: unknown, ctx: Context) => {
      const [items, adjustments] = await Promise.all([
        parent.items ?? ctx.prisma.item.findMany({ where: { billId: parent.id } }),
        parent.adjustments ?? ctx.prisma.adjustment.findMany({ where: { billId: parent.id } }),
      ]);
      return items.reduce((total, item) => total + item.quantity * item.unitPriceCents, 0) +
        adjustments.reduce((total, adjustment) => total + (adjustment.type === "DISCOUNT" ? -adjustment.amountCents : adjustment.amountCents), 0);
    },
    items: (parent: BillParent, _args: unknown, ctx: Context) =>
      parent.items ?? ctx.prisma.item.findMany({ where: { billId: parent.id } }),
    participants: (parent: BillParent, _args: unknown, ctx: Context) =>
      parent.participants ?? ctx.prisma.billParticipant.findMany({ where: { billId: parent.id } }),
    adjustments: (parent: BillParent, _args: unknown, ctx: Context) =>
      parent.adjustments ?? ctx.prisma.adjustment.findMany({ where: { billId: parent.id }, orderBy: billIncludes.adjustments.orderBy }),
    settlements: (parent: BillParent, _args: unknown, ctx: Context) =>
      parent.settlements ?? ctx.prisma.settlement.findMany({ where: { billId: parent.id } }),
    myShareCents: async (parent: BillParent, _args: unknown, ctx: Context) => {
      // Calculate share for current user, returns null if user is not in the bill.
      if (!ctx.user) return null;
      
      const participants = parent.participants ?? (await ctx.prisma.billParticipant.findMany({ where: { billId: parent.id } }));
      const myParticipant = participants.find((participant) => participant.userId === ctx.user?.id);
      if (!myParticipant) return null;

      const items = parent.items?.every((item) => item.shares !== undefined)
        ? parent.items
        : await ctx.prisma.item.findMany({ where: { billId: parent.id }, include: { shares: true } });
      if (items.some((item) => !item.shares?.length)) return null;
      const adjustments = parent.adjustments ?? await ctx.prisma.adjustment.findMany({
        where: { billId: parent.id },
        orderBy: billIncludes.adjustments.orderBy,
      });
      const totals = computeBillTotals(
        items,
        items.flatMap(({ shares }) => shares ?? []),
        adjustments,
        participants.map(({ id }) => id),
        parent.roundingStrategy,
      );
      return totals[myParticipant.id] ?? 0;
    }
  },
  Item: {
    shares: (parent: ItemParent, _args: unknown, ctx: Context) =>
      parent.shares ?? ctx.prisma.itemShare.findMany({ where: { itemId: parent.id } }),
  },
  ItemShare: {
    participant: (parent: ItemShare, _args: unknown, ctx: Context) =>
      ctx.loaders.billParticipant.load(parent.participantId),
  },
  Settlement: {
    from: (parent: Settlement, _args: unknown, ctx: Context) =>
      ctx.loaders.billParticipant.load(parent.fromParticipantId),
    to: (parent: Settlement, _args: unknown, ctx: Context) =>
      ctx.loaders.billParticipant.load(parent.toParticipantId),
  },
};
