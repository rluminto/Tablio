import { createSchema } from "graphql-yoga";
import { Context } from "./context.js";
import { typeDefs } from "./schema/typeDefs.js";
import { resolvers } from "./schema/resolvers/index.js";
import { DateTimeScalar } from "./schema/scalars.js";

export const schema = createSchema<Context>({
  typeDefs,
  resolvers: {
    DateTime: DateTimeScalar,
    Query: {
      health: (): { ok: boolean; now: Date } => ({ ok: true, now: new Date() }),
      ...resolvers.Query,
    },
    Mutation: {
      ...resolvers.Mutation,
    },
    Subscription: resolvers.Subscription,
    Bill: resolvers.Bill,
    Item: resolvers.Item,
    ItemShare: resolvers.ItemShare,
    Settlement: resolvers.Settlement,
    Group: resolvers.Group,
    GroupMember: resolvers.GroupMember,
  },
});

