import type { Context } from "../../context.js";
import { QueryPaginationSchema } from "../inputs.js";
import { billIncludes, requireUser, requireBillAccess } from "../guards.js";

export const billQueries = {
  bill: async (_parent: unknown, args: { id: string }, ctx: Context) => {
    const { bill } = await requireBillAccess(String(args.id), ctx);
    return bill;
  },

  bills: async (_parent: unknown, args: { limit?: number; offset?: number }, ctx: Context) => {
    const user = requireUser(ctx);
    const { limit, offset } = QueryPaginationSchema.parse(args);
    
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
      include: billIncludes,
    });
  },
};
