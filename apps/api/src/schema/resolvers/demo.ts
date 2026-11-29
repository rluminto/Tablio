import { randomUUID } from "node:crypto";
import { GraphQLError } from "graphql";
import { signToken } from "../../auth.js";
import type { Context } from "../../context.js";
import { deleteExpiredDemos, listDemoReceiptExamples, seedDemoWorkspace } from "../../demo.js";

let windowEndsAt = 0;
let startsThisMinute = 0;

export const demoResolvers = {
  Query: {
    demoReceiptExamples: (_parent: unknown, _args: unknown, ctx: Context) =>
      ctx.user?.isDemo ? listDemoReceiptExamples(ctx.prisma, ctx.user.id) : [],
  },
  Mutation: {
    startDemo: async (_parent: unknown, _args: unknown, ctx: Context) => {
      if (!ctx.env.DEMO_ENABLED) {
        throw new GraphQLError("Demo accounts are unavailable here.", { extensions: { code: "FORBIDDEN" } });
      }
      const now = new Date();
      if (now.getTime() >= windowEndsAt) {
        startsThisMinute = 0;
        windowEndsAt = now.getTime() + 60_000;
      }
      if (startsThisMinute >= 30) {
        throw new GraphQLError("The demo is busy. Try again in a minute.", { extensions: { code: "RATE_LIMITED" } });
      }
      startsThisMinute += 1;

      const expiresAt = new Date(now.getTime() + 2 * 60 * 60 * 1_000);
      const user = await ctx.prisma.$transaction(async (tx) => {
        await deleteExpiredDemos(tx, now);
        const owner = await tx.user.create({
          data: {
            email: `demo-${randomUUID()}@tablio.local`,
            name: "Demo explorer",
            emailVerified: true,
            demoExpiresAt: expiresAt,
          },
        });
        await seedDemoWorkspace(tx, owner);
        return owner;
      }, { timeout: 20_000 });
      const token = signToken({ ...user, isDemo: true }, ctx.env.JWT_SECRET, expiresAt);
      return { token, user };
    },
  },
};
