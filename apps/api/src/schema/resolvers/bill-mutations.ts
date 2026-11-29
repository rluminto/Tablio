import { GraphQLError } from "graphql";
import { z } from "zod";
import type { Context } from "../../context.js";
import { publishBillUpdate } from "../../pubsub.js";
import {
  assertBillVersion,
  billIncludes,
  editBill,
  lockBill,
  nextBillVersion,
  requireBillAccess,
  requireParticipantOnBill,
  requireUser,
} from "../guards.js";
import {
  BillIdSchema,
  ConfirmParticipantInputSchema,
  CreateBillInputSchema,
  JoinBillInputSchema,
  SetPayerInputSchema,
  UpdateBillInputSchema,
} from "../inputs.js";
import { computeAndPersistSettlements, saveBillMoneyEdit } from "../settlements.js";

type CreateBillInput = z.infer<typeof CreateBillInputSchema>;
type JoinBillInput = z.infer<typeof JoinBillInputSchema>;
type UpdateBillInput = z.infer<typeof UpdateBillInputSchema>;

export const billMutations = {
  createBill: async (_parent: unknown, { input }: { input: CreateBillInput }, ctx: Context) => {
    const user = requireUser(ctx);
    const data = CreateBillInputSchema.parse(input);
    return ctx.prisma.$transaction(async (tx) => {
      const members = data.groupId
        ? await tx.groupMember.findMany({ where: { groupId: data.groupId }, include: { user: true } })
        : [];
      if (data.groupId && !members.some((member) => member.userId === user.id)) {
        throw new GraphQLError("Join this group before creating a bill", { extensions: { code: "FORBIDDEN" } });
      }

      const bill = await tx.bill.create({
        data: {
          title: data.title,
          currency: data.currency,
          groupId: data.groupId,
          roundingStrategy: data.roundingStrategy,
          createdBy: user.id,
          participants: {
            create: [
              { displayName: data.creatorDisplayName ?? user.name ?? "Host", userId: user.id },
              ...members.filter((member) => member.userId !== user.id).map((member) => ({
                userId: member.userId,
                displayName: member.displayName ?? member.user.name ?? "Guest",
              })),
            ],
          },
        },
        include: billIncludes,
      });
      const payer = bill.participants.find((participant) => participant.userId === user.id);
      return tx.bill.update({
        where: { id: bill.id },
        data: { payerParticipantId: payer?.id },
        include: billIncludes,
      });
    });
  },

  updateBill: async (_parent: unknown, { input }: { input: UpdateBillInput }, ctx: Context) => {
    const { billId, expectedUpdatedAt, ...data } = UpdateBillInputSchema.parse(input);
    const bill = await editBill(ctx, billId, async (tx, current) => {
      assertBillVersion(current, expectedUpdatedAt);
      if (Object.values(data).every((value) => value === undefined)) {
        throw new GraphQLError("No fields to update", { extensions: { code: "VALIDATION_ERROR" } });
      }
      const updated = await tx.bill.update({
        where: { id: billId },
        data: { ...data, updatedAt: nextBillVersion(current) },
        include: billIncludes,
      });
      if (updated.roundingStrategy !== current.roundingStrategy || updated.currency !== current.currency) {
        return saveBillMoneyEdit(tx, updated);
      }
      return updated;
    });
    publishBillUpdate(billId, "BILL_UPDATED");
    return bill;
  },

  deleteBill: async (_parent: unknown, args: { billId: string }, ctx: Context) => {
    const { billId } = BillIdSchema.parse(args);
    requireUser(ctx);
    await ctx.prisma.$transaction(async (tx) => {
      await lockBill(tx, billId);
      const { bill, user } = await requireBillAccess(billId, { prisma: tx, user: ctx.user });
      if (bill.createdBy !== user.id) {
        throw new GraphQLError("Only the bill creator can delete it", { extensions: { code: "FORBIDDEN" } });
      }
      await tx.settlement.deleteMany({ where: { billId } });
      await tx.bill.update({ where: { id: billId }, data: { payerParticipantId: null } });
      await tx.bill.delete({ where: { id: billId } });
    });
    return true;
  },

  joinBill: async (_parent: unknown, { input }: { input: JoinBillInput }, ctx: Context) => {
    const user = requireUser(ctx);
    const { billId, displayName } = JoinBillInputSchema.parse(input);
    const participant = await ctx.prisma.$transaction(async (tx) => {
      await lockBill(tx, billId);
      const bill = await tx.bill.findUnique({ where: { id: billId }, include: billIncludes });
      if (!bill) throw new GraphQLError("Bill not found", { extensions: { code: "NOT_FOUND" } });

      const alreadyParticipates = bill.createdBy === user.id || bill.participants.some((person) => person.userId === user.id);
      if (!alreadyParticipates) {
        const groupMember = bill.groupId && await tx.groupMember.findUnique({
          where: { groupId_userId: { groupId: bill.groupId, userId: user.id } },
        });
        if (bill.status !== "OPEN" || (bill.groupId && !groupMember) || user.isDemo) {
          throw new GraphQLError("You do not have access to join this bill", { extensions: { code: "FORBIDDEN" } });
        }
        const creator = bill.createdBy && await tx.user.findUnique({
          where: { id: bill.createdBy }, select: { demoExpiresAt: true },
        });
        if (creator && creator.demoExpiresAt) {
          throw new GraphQLError("This bill is part of a private demo", { extensions: { code: "FORBIDDEN" } });
        }
      }
      if (bill.status === "FINALIZED") {
        throw new GraphQLError("Cannot join a finalized bill", { extensions: { code: "BILL_FINALIZED" } });
      }

      const created = await tx.billParticipant.create({
        data: { billId, displayName, userId: alreadyParticipates ? null : user.id },
      });
      await saveBillMoneyEdit(tx, bill);
      return created;
    });
    publishBillUpdate(billId, "PARTICIPANT_JOINED");
    return participant;
  },

  removeParticipant: async (_parent: unknown, { billId, participantId }: { billId: string; participantId: string }, ctx: Context) => {
    const updated = await editBill(ctx, billId, async (tx, bill, user) => {
      const participant = bill.participants.find(({ id }) => id === participantId);
      if (!participant) {
        throw new GraphQLError("Participant not found on this bill", { extensions: { code: "NOT_FOUND" } });
      }
      if (bill.createdBy !== user.id && participant.userId !== user.id) {
        throw new GraphQLError("Only the bill creator can remove other participants", { extensions: { code: "FORBIDDEN" } });
      }
      if (bill.participants.length <= 1) {
        throw new GraphQLError("Cannot remove the last participant", { extensions: { code: "VALIDATION_ERROR" } });
      }
      if (bill.payerParticipantId === participantId) {
        throw new GraphQLError("Choose another payer before removing this participant", { extensions: { code: "VALIDATION_ERROR" } });
      }
      const orphaned = bill.items.filter((item) => item.shares.length > 0 && item.shares.every((share) => share.participantId === participantId));
      if (orphaned.length > 0) {
        throw new GraphQLError(`Reassign these items before removing this participant: ${orphaned.map((item) => item.name).join(", ")}`, {
          extensions: { code: "VALIDATION_ERROR" },
        });
      }

      await tx.settlement.deleteMany({ where: { billId } });
      await tx.billParticipant.delete({ where: { id: participantId, billId } });
      return saveBillMoneyEdit(tx, bill);
    });
    publishBillUpdate(billId, "PARTICIPANT_REMOVED");
    return updated;
  },

  setPayer: async (_parent: unknown, args: { billId: string; participantId: string }, ctx: Context) => {
    const { billId, participantId } = SetPayerInputSchema.parse(args);
    const bill = await editBill(ctx, billId, async (tx, current) => {
      await requireParticipantOnBill(billId, participantId, { prisma: tx });
      if (current.payerParticipantId === participantId) return current;
      await tx.bill.update({ where: { id: billId }, data: { payerParticipantId: participantId } });
      return saveBillMoneyEdit(tx, current);
    });
    publishBillUpdate(billId, "PAYER_CHANGED");
    return bill;
  },

  confirmParticipant: async (_parent: unknown, args: { billId: string; participantId: string }, ctx: Context) => {
    const { billId, participantId } = ConfirmParticipantInputSchema.parse(args);
    const updated = await editBill(ctx, billId, async (tx, bill, user) => {
      const participant = bill.participants.find(({ id }) => id === participantId);
      if (!participant) throw new GraphQLError("Participant not found on this bill", { extensions: { code: "NOT_FOUND" } });
      const payer = bill.participants.find(({ id }) => id === bill.payerParticipantId);
      if (participant.userId !== user.id && payer?.userId !== user.id && !(bill.createdBy === user.id && !payer?.userId)) {
        throw new GraphQLError("You can only confirm your own payment", { extensions: { code: "FORBIDDEN" } });
      }
      return tx.billParticipant.update({
        where: { id: participantId },
        data: { confirmedAt: participant.confirmedAt ? null : new Date() },
      });
    });
    publishBillUpdate(billId, "PARTICIPANT_CONFIRMED");
    return updated;
  },

  finalizeBill: async (_parent: unknown, args: { billId: string }, ctx: Context) => {
    const { billId } = BillIdSchema.parse(args);
    const updated = await editBill(ctx, billId, async (tx, bill, user) => {
      if (bill.status === "DRAFT" || !bill.payerParticipantId || !bill.items.length) {
        throw new GraphQLError("Publish the bill with a payer and at least one item before settling it", {
          extensions: { code: "VALIDATION_ERROR" },
        });
      }
      const payer = bill.participants.find(({ id }) => id === bill.payerParticipantId);
      if (payer?.userId !== user.id && !bill.participants.every((participant) => participant.confirmedAt !== null)) {
        throw new GraphQLError("Everyone must confirm before the bill can be settled, or the payer can settle it", {
          extensions: { code: "VALIDATION_ERROR" },
        });
      }
      await computeAndPersistSettlements(tx, bill);
      return tx.bill.update({
        where: { id: billId },
        data: { status: "FINALIZED", updatedAt: nextBillVersion(bill) },
        include: billIncludes,
      });
    });
    publishBillUpdate(billId, "BILL_FINALIZED");
    return updated;
  },

  computeSettlement: async (_parent: unknown, args: { billId: string }, ctx: Context) => {
    const { billId } = BillIdSchema.parse(args);
    requireUser(ctx);
    return ctx.prisma.$transaction(async (tx) => {
      await lockBill(tx, billId);
      const { bill } = await requireBillAccess(billId, { prisma: tx, user: ctx.user });
      return computeAndPersistSettlements(tx, bill);
    });
  },

  publishBill: async (_parent: unknown, args: { billId: string }, ctx: Context) => {
    const { billId } = BillIdSchema.parse(args);
    const updated = await editBill(ctx, billId, async (tx, bill) => {
      if (bill.status === "OPEN") return bill;
      await computeAndPersistSettlements(tx, bill);
      return tx.bill.update({
        where: { id: billId },
        data: { status: "OPEN", updatedAt: nextBillVersion(bill) },
        include: billIncludes,
      });
    });
    publishBillUpdate(billId, "BILL_PUBLISHED");
    return updated;
  },
};
