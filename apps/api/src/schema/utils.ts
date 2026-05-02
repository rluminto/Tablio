import { GraphQLError } from "graphql";

export function assertNonEmptyShares(shares: Array<{ shareWeight: number }> | null | undefined) {
  if (!shares || shares.length === 0) {
    throw new GraphQLError("Item must have at least one participant share", {
      extensions: { code: "VALIDATION_ERROR" },
    });
  }
}
