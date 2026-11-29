import type { Context } from "../../context.js";
import { publishBillUpdate } from "../../pubsub.js";
import { applyReceipt, readReceiptReview } from "../../receipts/service.js";

export const receiptResolvers = {
  Query: {
    receiptReview: (_parent: unknown, { billId }: { billId: string }, ctx: Context) =>
      readReceiptReview(ctx, billId),
  },
  Mutation: {
    applyReceipt: async (
      _parent: unknown,
      { billId, scanId, receipt, expectedBillUpdatedAt }: {
        billId: string; scanId: string; receipt: unknown; expectedBillUpdatedAt: Date;
      },
      ctx: Context,
    ) => {
      await applyReceipt(ctx, billId, scanId, receipt, expectedBillUpdatedAt);
      publishBillUpdate(billId, "ITEM_ADDED");
      return true;
    },
  },
};
