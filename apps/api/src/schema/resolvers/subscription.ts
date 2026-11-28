import { pipe, filter } from "graphql-yoga";
import { pubsub, BillUpdatedPayload, PresencePayload } from "../../pubsub.js";
import { Context } from "../../context.js";
import { requireBillAccess } from "../guards.js";

export const subscriptionResolvers = {
  Subscription: {
    billUpdated: {
      subscribe: async (_parent: unknown, args: { billId: string }, ctx: Context) => {
        await requireBillAccess(args.billId, ctx);
        return pipe(
          pubsub.subscribe("billUpdated"),
          filter((payload: BillUpdatedPayload) => payload.billId === args.billId)
        );
      },
      resolve: (payload: BillUpdatedPayload) => payload,
    },
    presenceUpdated: {
      subscribe: async (_parent: unknown, args: { billId: string }, ctx: Context) => {
        await requireBillAccess(args.billId, ctx);
        return pipe(
          pubsub.subscribe("presenceUpdated"),
          filter((payload: PresencePayload) => payload.billId === args.billId)
        );
      },
      resolve: (payload: PresencePayload) => payload,
    },
  },
};
