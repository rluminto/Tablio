import { authResolvers } from "./auth.js";
import { billResolvers } from "./bill.js";
import { demoResolvers } from "./demo.js";
import { friendResolvers } from "./friend.js";
import { groupResolvers } from "./group.js";
import { receiptResolvers } from "./receipt.js";
import { subscriptionResolvers } from "./subscription.js";
import { telemetryResolvers } from "./telemetry.js";

export const resolvers = {
  Query: {
    ...authResolvers.Query,
    ...billResolvers.Query,
    ...demoResolvers.Query,
    ...groupResolvers.Query,
    ...friendResolvers.Query,
    ...receiptResolvers.Query,
  },
  Mutation: {
    ...authResolvers.Mutation,
    ...demoResolvers.Mutation,
    ...receiptResolvers.Mutation,
    ...billResolvers.Mutation,
    ...groupResolvers.Mutation,
    ...friendResolvers.Mutation,
    ...telemetryResolvers.Mutation,
  },
  Subscription: subscriptionResolvers.Subscription,
  Bill: billResolvers.Bill,
  Item: billResolvers.Item,
  ItemShare: billResolvers.ItemShare,
  Settlement: billResolvers.Settlement,
  Group: groupResolvers.Group,
  GroupMember: groupResolvers.GroupMember,
  Friend: friendResolvers.Friend,
};
