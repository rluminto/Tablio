import type { Context } from "../../context.js";
import { QueryPaginationSchema } from "../inputs.js";
import { billIncludes, requireUser, requireBillAccess } from "../guards.js";
import type { BillStatus } from "@prisma/client";

export const billQueries = {
  bill: async (_parent: unknown, args: { id: string }, ctx: Context) => {
    const { bill } = await requireBillAccess(String(args.id), ctx);
    return bill;
  },

  bills: async (_parent: unknown, args: { limit?: number; offset?: number; search?: string; status?: BillStatus; groupId?: string; oldestFirst?: boolean }, ctx: Context) => {
    const user = requireUser(ctx);
    const { limit, offset } = QueryPaginationSchema.parse(args);
    
    return ctx.prisma.bill.findMany({
      take: limit,
      skip: offset,
      where: {
        ...(args.search?.trim() ? { title: { contains: args.search.trim().slice(0, 80), mode: "insensitive" } } : {}),
        ...(args.status ? { status: args.status } : {}),
        ...(args.groupId ? { groupId: args.groupId } : {}),
        OR: [
          { createdBy: user.id },
          { participants: { some: { userId: user.id } } },
        ],
      },
      orderBy: [{ createdAt: args.oldestFirst ? "asc" : "desc" }, { id: args.oldestFirst ? "asc" : "desc" }],
      include: billIncludes,
    });
  },
};
