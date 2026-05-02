import { GraphQLError } from "graphql";
import { Context } from "../context.js";

/**
 * Ensures the request is from an authenticated user.
 * Throws UNAUTHENTICATED if no valid token is present.
 */
export function requireUser(ctx: Context) {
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
export async function requireBillAccess(billId: string, ctx: Context) {
  const user = requireUser(ctx);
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
export async function requireBillOpen(billId: string, ctx: Context) {
  const { user, bill } = await requireBillAccess(billId, ctx);

  if (bill.status === "FINALIZED") {
    throw new GraphQLError("Cannot modify a finalized bill", {
      extensions: { code: "BILL_FINALIZED" },
    });
  }

  return { user, bill };
}

/**
 * Validates that all participantIds in shares belong to the specified bill.
 */
export async function validateShareParticipants(
  billId: string,
  shares: Array<{ participantId: string }>,
  ctx: Context,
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
