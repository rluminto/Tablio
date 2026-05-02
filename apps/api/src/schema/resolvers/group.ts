import type { Prisma } from "@prisma/client";
import { GraphQLError } from "graphql";
import { z } from "zod";
import { Context } from "../../context.js";
import { requireUser } from "../guards.js";
import { AddGroupMemberInputSchema, CreateGroupInputSchema, RemoveGroupMemberInputSchema } from "../inputs.js";

type CreateGroupInput = z.infer<typeof CreateGroupInputSchema>;
type AddGroupMemberInput = z.infer<typeof AddGroupMemberInputSchema>;
type RemoveGroupMemberInput = z.infer<typeof RemoveGroupMemberInputSchema>;

export const groupResolvers = {
  Query: {
    groups: async (_parent: unknown, _args: unknown, ctx: Context) => {
      const user = requireUser(ctx);
      return ctx.prisma.group.findMany({
        where: { members: { some: { userId: user.id } } },
        orderBy: { createdAt: "desc" },
      });
    },
    group: async (_parent: unknown, args: { id: string }, ctx: Context) => {
      const user = requireUser(ctx);
      const groupId = String(args.id);
      const membership = await ctx.prisma.groupMember.findFirst({ where: { groupId, userId: user.id } });
      if (!membership) {
        throw new GraphQLError("Not a group member", { extensions: { code: "FORBIDDEN" } });
      }
      return ctx.prisma.group.findUnique({ where: { id: groupId } });
    },
  },
  Mutation: {
    createGroup: async (_parent: unknown, { input }: { input: CreateGroupInput }, ctx: Context) => {
      const user = requireUser(ctx);
      const data = CreateGroupInputSchema.parse(input);

      return ctx.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        const group = await tx.group.create({
          data: {
            name: data.name,
            ownerId: user.id,
          },
        });

        await tx.groupMember.create({
          data: {
            groupId: group.id,
            userId: user.id,
            role: "OWNER",
            displayName: user.name ?? null,
          },
        });

        return group;
      });
    },
    addGroupMember: async (_parent: unknown, { input }: { input: AddGroupMemberInput }, ctx: Context) => {
      const user = requireUser(ctx);
      const data = AddGroupMemberInputSchema.parse(input);

      const membership = await ctx.prisma.groupMember.findFirst({ where: { groupId: data.groupId, userId: user.id } });
      if (!membership) {
        throw new GraphQLError("Not a group member", { extensions: { code: "FORBIDDEN" } });
      }

      // Create a guest user record to satisfy the FK constraint.
      // Guest users have a synthetic email and no password — they can never sign in.
      const guestEmail = `guest_${Date.now()}_${Math.random().toString(36).slice(2)}@tablio.local`;
      const guest = await ctx.prisma.user.create({
        data: {
          email: guestEmail,
          name: data.displayName,
        },
      });

      return ctx.prisma.groupMember.create({
        data: {
          groupId: data.groupId,
          userId: guest.id,
          role: data.role ?? "MEMBER",
          displayName: data.displayName,
        },
      });
    },
    removeGroupMember: async (_parent: unknown, { input }: { input: RemoveGroupMemberInput }, ctx: Context) => {
      const user = requireUser(ctx);
      const data = RemoveGroupMemberInputSchema.parse(input);
      const group = await ctx.prisma.group.findUnique({ where: { id: data.groupId } });
      if (!group) {
        throw new GraphQLError("Group not found", { extensions: { code: "NOT_FOUND" } });
      }
      if (group.ownerId !== user.id) {
        throw new GraphQLError("Only the owner can remove members", { extensions: { code: "FORBIDDEN" } });
      }

      await ctx.prisma.groupMember.delete({ where: { id: data.memberId } });
      return true;
    },
  },
  Group: {
    owner: (parent: any, _args: unknown, ctx: Context) => ctx.prisma.user.findUnique({ where: { id: parent.ownerId } }),
    members: (parent: any, _args: unknown, ctx: Context) =>
      ctx.prisma.groupMember.findMany({ where: { groupId: parent.id }, orderBy: { createdAt: "asc" } }),
    bills: (parent: any, _args: unknown, ctx: Context) => ctx.prisma.bill.findMany({ where: { groupId: parent.id } }),
  },
  GroupMember: {
    user: (parent: any, _args: unknown, ctx: Context) => ctx.prisma.user.findUnique({ where: { id: parent.userId } }),
  },
};
