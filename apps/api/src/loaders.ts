import DataLoader from "dataloader";
import type { PrismaClient, BillParticipant } from "@prisma/client";

/**
 * Creates per-request DataLoaders to prevent N+1 queries.
 * Each loader batches individual findUnique calls into a single findMany.
 */
export function createLoaders(prisma: PrismaClient) {
  return {
    /** Batch-load BillParticipants by ID */
    billParticipant: new DataLoader<string, BillParticipant | null>(async (ids) => {
      const participants = await prisma.billParticipant.findMany({
        where: { id: { in: [...ids] } },
      });
      const byId = new Map(participants.map((p) => [p.id, p]));
      return ids.map((id) => byId.get(id) ?? null);
    }),
  };
}

export type Loaders = ReturnType<typeof createLoaders>;
