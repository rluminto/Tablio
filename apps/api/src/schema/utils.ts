import { GraphQLError } from "graphql";

export function assertNonEmptyShares(shares: Array<{ shareWeight: number; participantId?: string }> | null | undefined) {
  if (!shares || shares.length === 0) {
    throw new GraphQLError("Item must have at least one participant share", {
      extensions: { code: "VALIDATION_ERROR" },
    });
  }
  const participantIds = shares.flatMap(({ participantId }) => participantId ? [participantId] : []);
  if (new Set(participantIds).size !== participantIds.length) {
    throw new GraphQLError("Each participant can have one share per item", {
      extensions: { code: "VALIDATION_ERROR" },
    });
  }
}
