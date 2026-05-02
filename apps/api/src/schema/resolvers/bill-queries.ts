import type { Context } from "../../context.js";
import { requireUser, requireBillAccess } from "../guards.js";

export const billQueries = {
  bill: async (_parent: unknown, args: { id: string }, ctx: Context) => {
    const { bill } = await requireBillAccess(String(args.id), ctx);
    return bill;
  },

  bills: async (_parent: unknown, args: { limit?: number; offset?: number }, ctx: Context) => {
    const user = requireUser(ctx);
    const limit = args.limit || 50;
    const offset = args.offset || 0;
    
    return ctx.prisma.bill.findMany({
      take: limit,
      skip: offset,
      where: {
        OR: [
          { createdBy: user.id },
          { participants: { some: { userId: user.id } } },
        ],
      },
      orderBy: { createdAt: "desc" },
      include: {
        participants: true,
        settlements: true,
      },
    });
  },

  receiptItems: async (_parent: unknown, args: { billId: string }, ctx: Context) => {
    await requireBillAccess(args.billId, ctx);
    return ctx.prisma.receiptItem.findMany({
      where: { billId: args.billId, applied: false },
      orderBy: { createdAt: "asc" },
    });
  },
};
