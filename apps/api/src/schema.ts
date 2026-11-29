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
      appCapabilities: (_parent: unknown, _args: unknown, ctx: Context) => ({
        accountEmailEnabled: ctx.env.EMAIL_DELIVERY !== "disabled",
        stagingMode: ctx.env.STAGING_MODE,
        demoEnabled: ctx.env.DEMO_ENABLED,
      }),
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
    Friend: resolvers.Friend,
    User: {
      isDemo: (parent: { demoExpiresAt?: Date | null }) => !!parent.demoExpiresAt,
    },
  },
});

