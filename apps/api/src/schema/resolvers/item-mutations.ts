import { GraphQLError } from "graphql";
import { z } from "zod";
import type { Context } from "../../context.js";
import { publishBillUpdate } from "../../pubsub.js";
import { assertBillVersion, editBill, nextBillVersion, requireUser } from "../guards.js";
import {
  AddItemInputSchema,
  SetAdjustmentsInputSchema,
  SetItemParticipantsInputSchema,
  UpdateItemInputSchema,
} from "../inputs.js";
import { assertBillMoney, billSubtotal, saveBillMoneyEdit } from "../settlements.js";
import { assertNonEmptyShares } from "../utils.js";

type AddItemInput = z.infer<typeof AddItemInputSchema>;
type SetItemParticipantsInput = z.infer<typeof SetItemParticipantsInputSchema>;
type SetAdjustmentsInput = z.infer<typeof SetAdjustmentsInputSchema>;
type UpdateItemInput = z.infer<typeof UpdateItemInputSchema>;

async function findItemBillId(itemId: string, ctx: Context) {
  requireUser(ctx);
  const item = await ctx.prisma.item.findUnique({ where: { id: itemId }, select: { billId: true } });
  if (!item) throw new GraphQLError("Item not found", { extensions: { code: "NOT_FOUND" } });
  return item.billId;
}

function findBillItem<T extends { id: string }>(items: T[], itemId: string) {
  const item = items.find(({ id }) => id === itemId);
  if (!item) throw new GraphQLError("Item not found", { extensions: { code: "NOT_FOUND" } });
  return item;
}

function validateShares(shares: AddItemInput["shares"], participants: Array<{ id: string }>) {
  assertNonEmptyShares(shares);
  const participantIds = new Set(participants.map(({ id }) => id));
  if (shares.some(({ participantId }) => !participantIds.has(participantId))) {
    throw new GraphQLError("Select participants from this bill", { extensions: { code: "VALIDATION_ERROR" } });
  }
}

export const itemMutations = {
  addItem: async (_parent: unknown, { input }: { input: AddItemInput }, ctx: Context) => {
    const { billId, expectedBillUpdatedAt, shares, ...data } = AddItemInputSchema.parse(input);
    const item = await editBill(ctx, billId, async (tx, bill) => {
      assertBillVersion(bill, expectedBillUpdatedAt);
      validateShares(shares, bill.participants);
      assertBillMoney(billSubtotal([...bill.items, data]), bill.adjustments);
      const created = await tx.item.create({
        data: { ...data, billId, shares: { create: shares } },
        include: { shares: true },
      });
      await saveBillMoneyEdit(tx, bill);
      return created;
    });
    publishBillUpdate(billId, "ITEM_ADDED");
    return item;
  },

  updateItem: async (_parent: unknown, { input }: { input: UpdateItemInput }, ctx: Context) => {
    const { itemId, expectedBillUpdatedAt, ...data } = UpdateItemInputSchema.parse(input);
    const billId = await findItemBillId(itemId, ctx);
    const item = await editBill(ctx, billId, async (tx, bill) => {
      assertBillVersion(bill, expectedBillUpdatedAt);
      const current = findBillItem(bill.items, itemId);
      const replacement = { ...current, ...data };
      assertBillMoney(billSubtotal(bill.items.map((item) => item.id === itemId ? replacement : item)), bill.adjustments);
      const updated = await tx.item.update({ where: { id: itemId }, data, include: { shares: true } });
      if (replacement.unitPriceCents !== current.unitPriceCents || replacement.quantity !== current.quantity) {
        await saveBillMoneyEdit(tx, bill);
      } else {
        await tx.bill.update({ where: { id: billId }, data: { updatedAt: nextBillVersion(bill) } });
      }
      return updated;
    });
    publishBillUpdate(billId, "ITEM_UPDATED");
    return item;
  },

  deleteItem: async (
    _parent: unknown,
    { itemId, expectedBillUpdatedAt }: { itemId: string; expectedBillUpdatedAt?: Date },
    ctx: Context,
  ) => {
    const billId = await findItemBillId(itemId, ctx);
    await editBill(ctx, billId, async (tx, bill) => {
      assertBillVersion(bill, expectedBillUpdatedAt);
      findBillItem(bill.items, itemId);
      assertBillMoney(billSubtotal(bill.items.filter(({ id }) => id !== itemId)), bill.adjustments);
      await tx.item.delete({ where: { id: itemId } });
      await saveBillMoneyEdit(tx, bill);
    });
    publishBillUpdate(billId, "ITEM_DELETED");
    return true;
  },

  setItemParticipants: async (_parent: unknown, { input }: { input: SetItemParticipantsInput }, ctx: Context) => {
    const { itemId, shares, expectedBillUpdatedAt } = SetItemParticipantsInputSchema.parse(input);
    const billId = await findItemBillId(itemId, ctx);
    const updated = await editBill(ctx, billId, async (tx, bill) => {
      assertBillVersion(bill, expectedBillUpdatedAt);
      findBillItem(bill.items, itemId);
      validateShares(shares, bill.participants);
      const item = await tx.item.update({
        where: { id: itemId },
        data: { shares: { deleteMany: {}, create: shares } },
        include: { shares: true },
      });
      await saveBillMoneyEdit(tx, bill);
      return item;
    });
    publishBillUpdate(billId, "ITEM_UPDATED");
    return updated;
  },

  setAdjustments: async (_parent: unknown, { input }: { input: SetAdjustmentsInput }, ctx: Context) => {
    const { billId, adjustments, expectedBillUpdatedAt } = SetAdjustmentsInputSchema.parse(input);
    const updated = await editBill(ctx, billId, async (tx, bill) => {
      assertBillVersion(bill, expectedBillUpdatedAt);
      assertBillMoney(billSubtotal(bill.items), adjustments);
      await tx.adjustment.deleteMany({ where: { billId } });
      if (adjustments.length) {
        await tx.adjustment.createMany({ data: adjustments.map((adjustment) => ({ ...adjustment, billId })) });
      }
      return (await saveBillMoneyEdit(tx, bill)).adjustments;
    });
    publishBillUpdate(billId, "ADJUSTMENT_CHANGED");
    return updated;
  },
};
