import { pipe, filter } from "graphql-yoga";
import { pubsub, BillUpdatedPayload, PresencePayload } from "../../pubsub.js";
import { Context } from "../../context.js";

export const subscriptionResolvers = {
  Subscription: {
    billUpdated: {
      subscribe: (_parent: unknown, args: { billId: string }, _ctx: Context) => {
        return pipe(
          pubsub.subscribe("billUpdated"),
          filter((payload: BillUpdatedPayload) => payload.billId === args.billId)
        );
      },
      resolve: (payload: BillUpdatedPayload) => payload,
    },
    presenceUpdated: {
      subscribe: (_parent: unknown, args: { billId: string }, _ctx: Context) => {
        return pipe(
          pubsub.subscribe("presenceUpdated"),
          filter((payload: PresencePayload) => payload.billId === args.billId)
        );
      },
      resolve: (payload: PresencePayload) => payload,
    },
  },
};
