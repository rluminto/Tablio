import { GraphQLError } from "graphql";
import type { Prisma } from "@prisma/client";
import { Context } from "../context.js";

export const billIncludes = {
  participants: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
  items: { include: { shares: true } },
  adjustments: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
  settlements: { orderBy: [{ fromParticipantId: "asc" }, { toParticipantId: "asc" }] },
} satisfies Prisma.BillInclude;

type BillGuardContext = { user: Context["user"]; prisma: Prisma.TransactionClient };

/**
 * Ensures the request is from an authenticated user.
 * Throws UNAUTHENTICATED if no valid token is present.
 */
export function requireUser(ctx: Pick<Context, "user">) {
  if (!ctx.user) {
    throw new GraphQLError("You must be signed in to perform this action", {
      extensions: { code: "UNAUTHENTICATED" },
    });
  }
  return ctx.user;
}

/**
 * Ensures the authenticated user has access to the specified bill.
 * A user has access if they are the creator OR a participant with a linked userId.
 * Returns the bill with full includes for downstream use.
 */
export async function requireBillAccess(billId: string, ctx: BillGuardContext) {
  const user = requireUser(ctx);
  const bill = await ctx.prisma.bill.findUnique({
    where: { id: billId },
    include: billIncludes,
  });

  if (!bill) {
    throw new GraphQLError("Bill not found", {
      extensions: { code: "NOT_FOUND" },
    });
  }

  const isCreator = bill.createdBy === user.id;
  const isParticipant = bill.participants.some((p) => p.userId === user.id);

  if (!isCreator && !isParticipant) {
    throw new GraphQLError("You do not have access to this bill", {
      extensions: { code: "FORBIDDEN" },
    });
  }

  return { user, bill };
}

/**
 * Ensures the bill is not finalized (still OPEN).
 * Calls requireBillAccess internally, so also handles auth + access.
 * Use for any mutation that modifies bill data.
 */
export async function requireBillOpen(billId: string, ctx: BillGuardContext) {
  const { user, bill } = await requireBillAccess(billId, ctx);

  if (bill.status === "FINALIZED") {
    throw new GraphQLError("Cannot modify a finalized bill", {
      extensions: { code: "BILL_FINALIZED" },
    });
  }

  return { user, bill };
}

export async function lockBill(tx: Prisma.TransactionClient, billId: string) {
  await tx.$queryRaw`SELECT id FROM "Bill" WHERE id = ${billId} FOR UPDATE`;
}

export type BillWithDetails = Prisma.BillGetPayload<{ include: typeof billIncludes }>;

export function assertBillVersion(bill: BillWithDetails, expectedUpdatedAt?: Date) {
  if (expectedUpdatedAt && bill.updatedAt.getTime() !== expectedUpdatedAt.getTime()) {
    throw new GraphQLError("This bill changed since you opened it. Refresh and try again.", {
      extensions: { code: "CONFLICT", currentUpdatedAt: bill.updatedAt.toISOString() },
    });
  }
}

export function nextBillVersion(bill: BillWithDetails) {
  return new Date(Math.max(Date.now(), bill.updatedAt.getTime() + 1));
}

export function editBill<T>(
  ctx: Context,
  billId: string,
  run: (tx: Prisma.TransactionClient, bill: BillWithDetails, user: NonNullable<Context["user"]>) => Promise<T>,
) {
  requireUser(ctx);
  return ctx.prisma.$transaction(async (tx) => {
    await lockBill(tx, billId);
    const { bill, user } = await requireBillOpen(billId, { prisma: tx, user: ctx.user });
    return run(tx, bill, user);
  });
}

/**
 * Validates that all participantIds in shares belong to the specified bill.
 */
export async function validateShareParticipants(
  billId: string,
  shares: Array<{ participantId: string }>,
  ctx: Pick<BillGuardContext, "prisma">,
) {
  const participants = await ctx.prisma.billParticipant.findMany({
    where: { billId },
    select: { id: true },
  });
  const validIds = new Set(participants.map((p) => p.id));

  for (const share of shares) {
    if (!validIds.has(share.participantId)) {
      throw new GraphQLError(
        `Participant ${share.participantId} does not belong to this bill`,
        { extensions: { code: "VALIDATION_ERROR" } },
      );
    }
  }
}

export async function requireParticipantOnBill(
  billId: string,
  participantId: string,
  ctx: Pick<BillGuardContext, "prisma">,
) {
  const participant = await ctx.prisma.billParticipant.findUnique({
    where: { id: participantId },
    select: { id: true, billId: true, confirmedAt: true },
  });

  if (!participant || participant.billId !== billId) {
    throw new GraphQLError("Participant not found on this bill", {
      extensions: { code: "NOT_FOUND" },
    });
  }

  return participant;
}
