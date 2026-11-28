import type {
  Group as PrismaGroup,
  GroupMember,
  Prisma,
  User,
} from "@prisma/client";
import { GraphQLError } from "graphql";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createAccountToken, hashAccountToken } from "../../auth.js";
import { Context } from "../../context.js";
import { requireUser } from "../guards.js";
import { AddGroupMemberInputSchema, CreateGroupInputSchema, GroupInviteCodeSchema, RemoveGroupMemberInputSchema } from "../inputs.js";

type CreateGroupInput = z.infer<typeof CreateGroupInputSchema>;
type AddGroupMemberInput = z.infer<typeof AddGroupMemberInputSchema>;
type RemoveGroupMemberInput = z.infer<typeof RemoveGroupMemberInputSchema>;

type GroupParent = PrismaGroup & {
  owner?: User;
  members?: GroupMember[];
};

type GroupMemberParent = GroupMember & {
  user?: User;
};

async function requireGroupManager(tx: Prisma.TransactionClient, groupId: string, userId: string) {
  const membership = await tx.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } } });
  if (!membership || membership.role === "MEMBER") {
    throw new GraphQLError("Only group owners and admins can add members", { extensions: { code: "FORBIDDEN" } });
  }
  return membership.role;
}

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

      return ctx.prisma.$transaction(async (tx) => {
        const role = await requireGroupManager(tx, data.groupId, user.id);
        if (data.role === "OWNER" || (data.role === "ADMIN" && role !== "OWNER")) {
          throw new GraphQLError("This role cannot be assigned", { extensions: { code: "FORBIDDEN" } });
        }
        const session = user.isDemo
          ? await tx.user.findUniqueOrThrow({ where: { id: user.id }, select: { demoExpiresAt: true } })
          : null;
        return tx.groupMember.create({
          data: {
            group: { connect: { id: data.groupId } },
            role: data.role,
            displayName: data.displayName,
            user: {
              create: {
                email: `guest-${randomUUID()}@tablio.local`,
                name: data.displayName,
                demoExpiresAt: session?.demoExpiresAt,
              },
            },
          },
        });
      });
    },
    createGroupInvite: async (_parent: unknown, { groupId }: { groupId: string }, ctx: Context) => {
      const user = requireUser(ctx);
      if (user.isDemo) {
        throw new GraphQLError("Group invites are available from registered accounts", { extensions: { code: "FORBIDDEN" } });
      }
      return ctx.prisma.$transaction(async (tx) => {
        await requireGroupManager(tx, groupId, user.id);
        const code = createAccountToken();
        await tx.group.update({
          where: { id: groupId },
          data: {
            inviteCodeHash: hashAccountToken(code),
            inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          },
        });
        return code;
      });
    },
    joinGroup: async (_parent: unknown, { code }: { code: string }, ctx: Context) => {
      const user = requireUser(ctx);
      if (user.isDemo) {
        throw new GraphQLError("Sign in with a registered account to join a group", { extensions: { code: "FORBIDDEN" } });
      }
      const hash = hashAccountToken(GroupInviteCodeSchema.parse(code));
      return ctx.prisma.$transaction(async (tx) => {
        const [invite] = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "Group"
          WHERE "inviteCodeHash" = ${hash} AND "inviteExpiresAt" > (NOW() AT TIME ZONE 'UTC')
          FOR UPDATE
        `;
        if (!invite) {
          throw new GraphQLError("This invite code is invalid or expired. Ask the group owner for a new code.", {
            extensions: { code: "VALIDATION_ERROR" },
          });
        }
        await tx.groupMember.upsert({
          where: { groupId_userId: { groupId: invite.id, userId: user.id } },
          create: { groupId: invite.id, userId: user.id, displayName: user.name },
          update: {},
        });
        return tx.group.findUniqueOrThrow({ where: { id: invite.id } });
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

      const member = await ctx.prisma.groupMember.findUnique({ where: { id: data.memberId } });
      if (!member || member.groupId !== data.groupId) {
        throw new GraphQLError("Group member not found", { extensions: { code: "NOT_FOUND" } });
      }
      if (member.userId === group.ownerId) {
        throw new GraphQLError("Cannot remove the group owner", { extensions: { code: "VALIDATION_ERROR" } });
      }

      await ctx.prisma.groupMember.delete({ where: { id: data.memberId } });
      return true;
    },
  },
  Group: {
    owner: (parent: GroupParent, _args: unknown, ctx: Context) =>
      parent.owner ?? ctx.prisma.user.findUnique({ where: { id: parent.ownerId } }),
    members: (parent: GroupParent, _args: unknown, ctx: Context) =>
      parent.members ?? ctx.prisma.groupMember.findMany({ where: { groupId: parent.id }, orderBy: { createdAt: "asc" } }),
    bills: (parent: GroupParent, _args: unknown, ctx: Context) => {
      const user = requireUser(ctx);
      return ctx.prisma.bill.findMany({
        where: {
          groupId: parent.id,
          OR: [{ createdBy: user.id }, { participants: { some: { userId: user.id } } }],
        },
      });
    },
  },
  GroupMember: {
    user: (parent: GroupMemberParent, _args: unknown, ctx: Context) =>
      parent.user ?? ctx.prisma.user.findUnique({ where: { id: parent.userId } }),
  },
};
