import type { Prisma } from "@prisma/client";
import { GraphQLError } from "graphql";
import { z } from "zod";
import type { Context } from "../../context.js";
import { publishBillUpdate } from "../../pubsub.js";
import {
  BillIdSchema,
  ConfirmParticipantInputSchema,
  CreateBillInputSchema,
  JoinBillInputSchema,
  SetPayerInputSchema,
  UpdateBillInputSchema,
} from "../inputs.js";
import { computeAndPersistSettlements } from "../settlements.js";
import { requireUser, requireBillAccess, requireBillOpen } from "../guards.js";

type CreateBillInput = z.infer<typeof CreateBillInputSchema>;
type JoinBillInput = z.infer<typeof JoinBillInputSchema>;
type UpdateBillInput = z.infer<typeof UpdateBillInputSchema>;

/** Helper to fetch a bill with full includes */
async function fetchBillFull(billId: string, ctx: Context) {
  return ctx.prisma.bill.findUnique({
    where: { id: billId },
    include: {
      participants: true,
      items: { include: { shares: true } },
      adjustments: true,
      settlements: true,
    },
  });
}

export const billMutations = {
  createBill: async (_parent: unknown, { input }: { input: CreateBillInput }, ctx: Context) => {
    const user = requireUser(ctx);
    const data = CreateBillInputSchema.parse(input);
    const rounding = data.roundingStrategy ?? "CENT";
    const creatorName = data.creatorDisplayName ?? user.name ?? "Host";

    return ctx.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const bill = await tx.bill.create({
        data: {
          title: data.title,
          currency: data.currency,
          groupId: data.groupId ?? null,
          roundingStrategy: rounding,
          createdBy: user.id,
          status: "DRAFT", // New bills start as drafts
        },
      });

      // Create participant for the creator (always first, set as payer)
      const participant = await tx.billParticipant.create({
        data: {
          billId: bill.id,
          displayName: creatorName,
          userId: user.id,
        },
      });

      // If a group was specified, add all other group members as participants
      if (data.groupId) {
        const groupMembers = await tx.groupMember.findMany({
          where: { groupId: data.groupId },
          include: { user: true },
        });

        for (const member of groupMembers) {
          // Skip the creator — already added above
          if (member.userId === user.id) continue;

          await tx.billParticipant.create({
            data: {
              billId: bill.id,
              displayName: member.displayName ?? member.user.name ?? "Guest",
              userId: member.userId,
            },
          });
        }
      }

      const updated = await tx.bill.update({
        where: { id: bill.id },
        data: { payerParticipantId: participant.id },
        include: {
          participants: true,
          items: { include: { shares: true } },
          adjustments: true,
          settlements: true,
        },
      });

      return updated;
    });
  },

  updateBill: async (_parent: unknown, { input }: { input: UpdateBillInput }, ctx: Context) => {
    const data = UpdateBillInputSchema.parse(input);
    await requireBillOpen(data.billId, ctx);

    const updateData: Record<string, unknown> = {};
    if (data.title !== undefined) updateData.title = data.title;
    if (data.currency !== undefined) updateData.currency = data.currency;
    if (data.roundingStrategy !== undefined) updateData.roundingStrategy = data.roundingStrategy;

    if (Object.keys(updateData).length === 0) {
      throw new GraphQLError("No fields to update", { extensions: { code: "VALIDATION_ERROR" } });
    }

    const bill = await ctx.prisma.bill.update({
      where: { id: data.billId },
      data: updateData,
      include: {
        participants: true,
        items: { include: { shares: true } },
        adjustments: true,
        settlements: true,
      },
    });
    publishBillUpdate(data.billId, "BILL_UPDATED");
    return bill;
  },

  deleteBill: async (_parent: unknown, { billId }: { billId: string }, ctx: Context) => {
    const data = BillIdSchema.parse({ billId });
    const { bill } = await requireBillAccess(data.billId, ctx);

    // Only the creator can delete a bill
    if (bill.createdBy !== ctx.user!.id) {
      throw new GraphQLError("Only the bill creator can delete it", {
        extensions: { code: "FORBIDDEN" },
      });
    }

    await ctx.prisma.bill.delete({ where: { id: data.billId } });
    return true;
  },

  joinBill: async (_parent: unknown, { input }: { input: JoinBillInput }, ctx: Context) => {
    const data = JoinBillInputSchema.parse(input);

    const bill = await ctx.prisma.bill.findUnique({ where: { id: data.billId } });
    if (!bill) {
      throw new GraphQLError("Bill not found", { extensions: { code: "NOT_FOUND" } });
    }
    if (bill.status === "FINALIZED") {
      throw new GraphQLError("Cannot join a finalized bill", { extensions: { code: "BILL_FINALIZED" } });
    }

    // If authenticated, check whether the user is already a participant.
    // If yes → they're adding a guest by name (don't link userId).
    // If no  → they're joining for themselves (link userId).
    const user = ctx.user;
    let linkUserId: string | null = null;
    if (user) {
      const existingParticipant = await ctx.prisma.billParticipant.findFirst({
        where: { billId: data.billId, userId: user.id },
      });
      if (existingParticipant) {
        // User is already on this bill — they're adding someone else
        linkUserId = null;
      } else {
        // User is joining for themselves
        linkUserId = user.id;
      }
    }

    const participant = await ctx.prisma.billParticipant.create({
      data: {
        billId: data.billId,
        displayName: data.displayName,
        userId: linkUserId,
      },
    });
    publishBillUpdate(data.billId, "PARTICIPANT_JOINED");
    return participant;
  },

  removeParticipant: async (
    _parent: unknown,
    { billId, participantId }: { billId: string; participantId: string },
    ctx: Context,
  ) => {
    const { bill } = await requireBillOpen(billId, ctx);

    if (bill.participants.length <= 1) {
      throw new GraphQLError("Cannot remove last participant", {
        extensions: { code: "VALIDATION_ERROR" },
      });
    }
    if (bill.payerParticipantId === participantId) {
      throw new GraphQLError("Cannot remove payer. Change payer first.", {
        extensions: { code: "VALIDATION_ERROR" },
      });
    }
    const items = await ctx.prisma.item.findMany({
      where: { billId },
      include: { shares: true },
    });
    const orphaned = items.filter(
      (item) => item.shares.length > 0 && item.shares.every((share) => share.participantId === participantId),
    );
    if (orphaned.length > 0) {
      const itemList = orphaned.map((item) => item.name).join(", ");
      throw new GraphQLError(`Cannot remove participant. Reassign these items first: ${itemList}`, {
        extensions: { code: "VALIDATION_ERROR" },
      });
    }

    await ctx.prisma.$transaction(async (tx) => {
      await tx.itemShare.deleteMany({ where: { participantId } });
      await tx.billParticipant.delete({ where: { id: participantId } });
    });

    const updated = await fetchBillFull(billId, ctx);
    publishBillUpdate(billId, "PARTICIPANT_REMOVED");
    return updated;
  },

  setPayer: async (_parent: unknown, { billId, participantId }: { billId: string; participantId: string }, ctx: Context) => {
    const data = SetPayerInputSchema.parse({ billId, participantId });
    await requireBillOpen(data.billId, ctx);

    const bill = await ctx.prisma.bill.update({
      where: { id: data.billId },
      data: { payerParticipantId: data.participantId },
      include: {
        participants: true,
        items: { include: { shares: true } },
        adjustments: true,
        settlements: true,
      },
    });
    publishBillUpdate(billId, "PAYER_CHANGED");
    return bill;
  },

  confirmParticipant: async (
    _parent: unknown,
    { billId, participantId }: { billId: string; participantId: string },
    ctx: Context,
  ) => {
    const data = ConfirmParticipantInputSchema.parse({ billId, participantId });
    await requireBillAccess(data.billId, ctx);

    const participant = await ctx.prisma.billParticipant.findUnique({
      where: { id: data.participantId },
    });
    if (!participant || participant.billId !== data.billId) {
      throw new GraphQLError("Participant not found on this bill", {
        extensions: { code: "NOT_FOUND" },
      });
    }

    const updated = await ctx.prisma.billParticipant.update({
      where: { id: data.participantId },
      data: { confirmedAt: participant.confirmedAt ? null : new Date() },
    });
    publishBillUpdate(data.billId, "PARTICIPANT_CONFIRMED");
    return updated;
  },

  finalizeBill: async (_parent: unknown, { billId }: { billId: string }, ctx: Context) => {
    const data = BillIdSchema.parse({ billId });
    const { user, bill: currentBill } = await requireBillOpen(data.billId, ctx);

    if (currentBill.status === "DRAFT") {
      throw new GraphQLError("Publish the bill before marking it as settled.", {
        extensions: { code: "VALIDATION_ERROR" },
      });
    }

    // Check: either the caller is the payer, or every participant has confirmed
    const payerParticipant = currentBill.participants.find(
      (p) => p.id === currentBill.payerParticipantId,
    );
    const callerIsPayer = payerParticipant?.userId === user.id;
    const allConfirmed = currentBill.participants.every((p) => p.confirmedAt !== null);

    if (!callerIsPayer && !allConfirmed) {
      throw new GraphQLError(
        "All participants must mark as done before the bill can be settled, or the payer can settle it.",
        { extensions: { code: "VALIDATION_ERROR" } },
      );
    }

    const bill = await ctx.prisma.bill.update({
      where: { id: data.billId },
      data: { status: "FINALIZED" },
      include: {
        participants: true,
        items: { include: { shares: true } },
        adjustments: true,
        settlements: true,
      },
    });
    publishBillUpdate(billId, "BILL_FINALIZED");
    return bill;
  },

  computeSettlement: async (_parent: unknown, { billId }: { billId: string }, ctx: Context) => {
    const data = BillIdSchema.parse({ billId });
    await requireBillAccess(data.billId, ctx);

    const settlements = await computeAndPersistSettlements(data.billId, ctx);
    publishBillUpdate(billId, "SETTLEMENT_COMPUTED");
    return settlements;
  },

  publishBill: async (_parent: unknown, { billId }: { billId: string }, ctx: Context) => {
    const data = BillIdSchema.parse({ billId });
    const { bill } = await requireBillOpen(data.billId, ctx);

    // Idempotent: if already OPEN just return it
    if (bill.status === "OPEN") {
      return bill;
    }

    // Transition DRAFT → OPEN
    const updated = await ctx.prisma.bill.update({
      where: { id: data.billId },
      data: { status: "OPEN" },
      include: {
        participants: true,
        items: { include: { shares: true } },
        adjustments: true,
        settlements: true,
      },
    });

    // Compute initial settlement if there is enough data
    if (updated.payerParticipantId && updated.items.length > 0) {
      await computeAndPersistSettlements(data.billId, ctx);
    }

    publishBillUpdate(data.billId, "BILL_PUBLISHED");
    return updated;
  },
};
