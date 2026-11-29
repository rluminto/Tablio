import type {
  Group as PrismaGroup,
  GroupMember,
  User,
} from "@prisma/client";
import { Prisma } from "@prisma/client";
import { GraphQLError } from "graphql";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createAccountToken, hashAccountToken } from "../../auth.js";
import { Context } from "../../context.js";
import { requireUser } from "../guards.js";
import { AddGroupMemberInputSchema, CreateGroupInputSchema, GroupInviteCodeSchema, QueryPaginationSchema, RemoveGroupMemberInputSchema } from "../inputs.js";

type CreateGroupInput = z.infer<typeof CreateGroupInputSchema>;
type AddGroupMemberInput = z.infer<typeof AddGroupMemberInputSchema>;
type RemoveGroupMemberInput = z.infer<typeof RemoveGroupMemberInputSchema>;

type GroupParent = PrismaGroup & {
  owner?: User;
  members?: GroupMember[];
  _count?: { members: number; bills?: number };
  memberCount?: number;
  billCount?: number;
  lastActivityAt?: Date;
};

const directoryOrder = {
  RECENT_ACTIVITY: Prisma.sql`"lastActivityAt" DESC, g.id DESC`,
  NAME: Prisma.sql`lower(g.name) ASC, g.id ASC`,
  NEWEST: Prisma.sql`g."createdAt" DESC, g.id DESC`,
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
    groups: async (_parent: unknown, args: { limit?: number; offset?: number; search?: string; sort?: keyof typeof directoryOrder }, ctx: Context) => {
      const user = requireUser(ctx);
      if (args.limit != null || args.offset != null || args.sort != null || args.search?.trim()) {
        const { limit, offset } = QueryPaginationSchema.parse(args);
        const search = args.search?.trim().slice(0, 80) ?? "";
        const order = directoryOrder[args.sort ?? "RECENT_ACTIVITY"];
        return ctx.prisma.$queryRaw<GroupParent[]>`
          SELECT g.*, members.count AS "memberCount", bills.count AS "billCount",
            GREATEST(g."updatedAt", members.latest, bills.latest) AS "lastActivityAt"
          FROM "Group" g
          JOIN "GroupMember" membership ON membership."groupId" = g.id AND membership."userId" = ${user.id}
          CROSS JOIN LATERAL (
            SELECT COUNT(*)::int AS count, MAX(m."updatedAt") AS latest
            FROM "GroupMember" m WHERE m."groupId" = g.id
          ) members
          CROSS JOIN LATERAL (
            SELECT COUNT(*)::int AS count, MAX(b."updatedAt") AS latest
            FROM "Bill" b
            WHERE b."groupId" = g.id AND (b."createdBy" = ${user.id} OR EXISTS (
              SELECT 1 FROM "BillParticipant" p WHERE p."billId" = b.id AND p."userId" = ${user.id}
            ))
          ) bills
          WHERE strpos(lower(g.name), lower(${search})) > 0 OR ${search} = ''
          ORDER BY ${order}
          LIMIT ${limit} OFFSET ${offset}
        `;
      }
      return ctx.prisma.group.findMany({
        where: { members: { some: { userId: user.id } } },
        include: { _count: { select: { members: true } } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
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
    memberCount: (parent: GroupParent, _args: unknown, ctx: Context) =>
      parent.memberCount ?? parent._count?.members ?? parent.members?.length ?? ctx.prisma.groupMember.count({ where: { groupId: parent.id } }),
    billCount: (parent: GroupParent, _args: unknown, ctx: Context) =>
      parent.billCount ?? ctx.prisma.bill.count({ where: { groupId: parent.id, ...visibleGroupBills(requireUser(ctx).id) } }),
    lastActivityAt: (parent: GroupParent) => parent.lastActivityAt ?? parent.updatedAt,
    bills: (parent: GroupParent, args: { limit?: number }, ctx: Context) => {
      const user = requireUser(ctx);
      return ctx.prisma.bill.findMany({
        where: { groupId: parent.id, ...visibleGroupBills(user.id) },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        ...(args.limit != null && { take: QueryPaginationSchema.parse(args).limit, include: { items: true, adjustments: true } }),
      });
    },
  },
  GroupMember: {
    user: (parent: GroupMemberParent, _args: unknown, ctx: Context) =>
      parent.user ?? ctx.prisma.user.findUnique({ where: { id: parent.userId } }),
  },
};

function visibleGroupBills(userId: string): Prisma.BillWhereInput {
  return { OR: [{ createdBy: userId }, { participants: { some: { userId } } }] };
}
