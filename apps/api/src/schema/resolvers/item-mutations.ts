import type { Prisma } from "@prisma/client";
import { GraphQLError } from "graphql";
import { z } from "zod";
import type { Context } from "../../context.js";
import { publishBillUpdate } from "../../pubsub.js";
import {
  AddItemInputSchema,
  AdjustmentInputSchema,
  SetAdjustmentsInputSchema,
  SetItemParticipantsInputSchema,
  UpdateItemInputSchema,
  ItemShareInputSchema,
} from "../inputs.js";
import { assertNonEmptyShares } from "../utils.js";
import { requireBillOpen, validateShareParticipants } from "../guards.js";

type ItemShareInput = z.infer<typeof ItemShareInputSchema>;
type AddItemInput = z.infer<typeof AddItemInputSchema>;
type SetItemParticipantsInput = z.infer<typeof SetItemParticipantsInputSchema>;
type AdjustmentInput = z.infer<typeof AdjustmentInputSchema>;
type SetAdjustmentsInput = z.infer<typeof SetAdjustmentsInputSchema>;
type UpdateItemInput = z.infer<typeof UpdateItemInputSchema>;

export const itemMutations = {
  addItem: async (_parent: unknown, { input }: { input: AddItemInput }, ctx: Context) => {
    const data = AddItemInputSchema.parse(input);
    await requireBillOpen(data.billId, ctx);
    assertNonEmptyShares(data.shares);
    await validateShareParticipants(data.billId, data.shares, ctx);

    const item = await ctx.prisma.item.create({
      data: {
        billId: data.billId,
        name: data.name,
        unitPriceCents: data.unitPriceCents,
        quantity: data.quantity ?? 1,
        shares: {
          create: data.shares.map((s: ItemShareInput) => ({
            participantId: s.participantId,
            shareWeight: s.shareWeight,
          })),
        },
      },
      include: { shares: true },
    });
    publishBillUpdate(data.billId, "ITEM_ADDED");
    return item;
  },

  updateItem: async (_parent: unknown, { input }: { input: UpdateItemInput }, ctx: Context) => {
    const data = UpdateItemInputSchema.parse(input);
    const existing = await ctx.prisma.item.findUnique({ where: { id: data.itemId } });
    if (!existing) {
      throw new GraphQLError("Item not found", { extensions: { code: "NOT_FOUND" } });
    }

    await requireBillOpen(existing.billId, ctx);

    const updateData: Prisma.ItemUpdateInput = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.unitPriceCents !== undefined) updateData.unitPriceCents = data.unitPriceCents;
    if (data.quantity !== undefined) updateData.quantity = data.quantity;

    const item = await ctx.prisma.item.update({
      where: { id: data.itemId },
      data: updateData,
      include: { shares: true },
    });
    publishBillUpdate(existing.billId, "ITEM_UPDATED");
    return item;
  },

  deleteItem: async (_parent: unknown, { itemId }: { itemId: string }, ctx: Context) => {
    const existing = await ctx.prisma.item.findUnique({ where: { id: itemId } });
    if (!existing) {
      throw new GraphQLError("Item not found", { extensions: { code: "NOT_FOUND" } });
    }

    await requireBillOpen(existing.billId, ctx);

    await ctx.prisma.$transaction(async (tx) => {
      await tx.itemShare.deleteMany({ where: { itemId } });
      await tx.item.delete({ where: { id: itemId } });
    });
    publishBillUpdate(existing.billId, "ITEM_DELETED");
    return true;
  },

  setItemParticipants: async (_parent: unknown, { input }: { input: SetItemParticipantsInput }, ctx: Context) => {
    const data = SetItemParticipantsInputSchema.parse(input);
    const itemId = data.itemId;
    assertNonEmptyShares(data.shares);

    const existing = await ctx.prisma.item.findUnique({ where: { id: itemId } });
    if (!existing) {
      throw new GraphQLError("Item not found", { extensions: { code: "NOT_FOUND" } });
    }

    await requireBillOpen(existing.billId, ctx);
    await validateShareParticipants(existing.billId, data.shares, ctx);

    const item = await ctx.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.itemShare.deleteMany({ where: { itemId } });
      const updated = await tx.item.update({
        where: { id: itemId },
        data: {
          shares: {
            create: data.shares.map((s: ItemShareInput) => ({ participantId: s.participantId, shareWeight: s.shareWeight })),
          },
        },
        include: { shares: true },
      });
      return updated;
    });
    publishBillUpdate(item.billId, "ITEM_UPDATED");
    return item;
  },

  setAdjustments: async (_parent: unknown, { input }: { input: SetAdjustmentsInput }, ctx: Context) => {
    const data = SetAdjustmentsInputSchema.parse(input);
    const billId = data.billId;
    await requireBillOpen(billId, ctx);

    await ctx.prisma.adjustment.deleteMany({ where: { billId } });
    if (data.adjustments.length === 0) {
      publishBillUpdate(billId, "ADJUSTMENT_CHANGED");
      return [];
    }
    const adjustments = await ctx.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.adjustment.createMany({
        data: data.adjustments.map((a: AdjustmentInput) => ({ billId, type: a.type, amountCents: a.amountCents, allocation: a.allocation })),
      });
      return tx.adjustment.findMany({ where: { billId } });
    });
    publishBillUpdate(billId, "ADJUSTMENT_CHANGED");
    return adjustments;
  },
};
