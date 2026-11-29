import type { Friend as PrismaFriend, User } from "@prisma/client";
import { z } from "zod";
import { GraphQLError } from "graphql";
import { Context } from "../../context.js";
import { normalizeEmail } from "../../auth.js";
import { requireUser } from "../guards.js";
import { SendFriendRequestInputSchema, RespondFriendRequestInputSchema } from "../inputs.js";

type FriendParent = PrismaFriend & {
  user?: User;
  friend?: User;
};

export const friendResolvers = {
  Query: {
    friends: async (_parent: unknown, _args: unknown, ctx: Context) => {
      const user = requireUser(ctx);
      return ctx.prisma.friend.findMany({
        where: {
          OR: [
            { userId: user.id, status: "ACCEPTED" },
            { friendUserId: user.id, status: "ACCEPTED" },
          ],
        },
        include: { user: true, friend: true },
      });
    },
    pendingFriendRequests: async (_parent: unknown, _args: unknown, ctx: Context) => {
      const user = requireUser(ctx);
      return ctx.prisma.friend.findMany({
        where: {
          friendUserId: user.id,
          status: "PENDING",
        },
        include: { user: true, friend: true },
      });
    },
  },
  Mutation: {
    sendFriendRequest: async (
      _parent: unknown,
      { input }: { input: z.infer<typeof SendFriendRequestInputSchema> },
      ctx: Context,
    ) => {
      const user = requireUser(ctx);
      const data = SendFriendRequestInputSchema.parse(input);
      const email = normalizeEmail(data.email);
      if (user.isDemo) {
        throw new GraphQLError("Friend requests are available from registered accounts", {
          extensions: { code: "FORBIDDEN" },
        });
      }

      const friendUser = await ctx.prisma.user.findUnique({ where: { email } });
      if (!friendUser || !friendUser.passwordHash) {
        throw new GraphQLError("User not found with that email", { extensions: { code: "NOT_FOUND" } });
      }
      if (friendUser.id === user.id) {
        throw new GraphQLError("Cannot send friend request to yourself", { extensions: { code: "VALIDATION_ERROR" } });
      }

      // Check if friendship already exists
      const existing = await ctx.prisma.friend.findFirst({
        where: {
          OR: [
            { userId: user.id, friendUserId: friendUser.id },
            { userId: friendUser.id, friendUserId: user.id },
          ],
        },
      });

      if (existing) {
        if (existing.status === "ACCEPTED") {
          throw new GraphQLError("Already friends", { extensions: { code: "VALIDATION_ERROR" } });
        }
        if (existing.status === "PENDING") {
          throw new GraphQLError("Friend request already pending", { extensions: { code: "VALIDATION_ERROR" } });
        }
        // Re-send if declined
        return ctx.prisma.friend.update({
          where: { id: existing.id },
          data: { status: "PENDING", userId: user.id, friendUserId: friendUser.id },
          include: { user: true, friend: true },
        });
      }

      return ctx.prisma.friend.create({
        data: {
          userId: user.id,
          friendUserId: friendUser.id,
          status: "PENDING",
        },
        include: { user: true, friend: true },
      });
    },
    respondFriendRequest: async (
      _parent: unknown,
      { input }: { input: z.infer<typeof RespondFriendRequestInputSchema> },
      ctx: Context,
    ) => {
      const user = requireUser(ctx);
      const data = RespondFriendRequestInputSchema.parse(input);

      const friendship = await ctx.prisma.friend.findUnique({ where: { id: data.friendshipId } });
      if (!friendship) {
        throw new GraphQLError("Friend request not found", { extensions: { code: "NOT_FOUND" } });
      }
      if (friendship.friendUserId !== user.id) {
        throw new GraphQLError("Not authorized to respond to this request", { extensions: { code: "FORBIDDEN" } });
      }
      if (friendship.status !== "PENDING") {
        throw new GraphQLError("Request is not pending", { extensions: { code: "VALIDATION_ERROR" } });
      }

      return ctx.prisma.friend.update({
        where: { id: data.friendshipId },
        data: { status: data.accept ? "ACCEPTED" : "DECLINED" },
        include: { user: true, friend: true },
      });
    },
    removeFriend: async (_parent: unknown, { friendshipId }: { friendshipId: string }, ctx: Context) => {
      const user = requireUser(ctx);

      const friendship = await ctx.prisma.friend.findUnique({ where: { id: friendshipId } });
      if (!friendship) {
        throw new GraphQLError("Friendship not found", { extensions: { code: "NOT_FOUND" } });
      }
      if (friendship.userId !== user.id && friendship.friendUserId !== user.id) {
        throw new GraphQLError("Not authorized to remove this friendship", { extensions: { code: "FORBIDDEN" } });
      }

      await ctx.prisma.friend.delete({ where: { id: friendshipId } });
      return true;
    },
  },
  Friend: {
    user: (parent: FriendParent, _args: unknown, ctx: Context) =>
      parent.user ?? ctx.prisma.user.findUnique({ where: { id: parent.userId } }),
    friend: (parent: FriendParent, _args: unknown, ctx: Context) =>
      parent.friend ?? ctx.prisma.user.findUnique({ where: { id: parent.friendUserId } }),
  },
};
