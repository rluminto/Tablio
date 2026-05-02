import { GraphQLError } from "graphql";
import type { Context } from "../../context.js";
import { publishPresence } from "../../pubsub.js";
import { requireBillAccess } from "../guards.js";

export const presenceMutations = {
  updatePresence: async (
    _parent: unknown,
    { billId, participantId }: { billId: string; participantId: string },
    ctx: Context,
  ) => {
    await requireBillAccess(billId, ctx);

    const participant = await ctx.prisma.billParticipant.findUnique({ where: { id: participantId } });
    if (!participant || participant.billId !== billId) {
      throw new GraphQLError("Participant not found", { extensions: { code: "NOT_FOUND" } });
    }
    publishPresence(billId, participantId, participant.displayName, true);
    return true;
  },
};
