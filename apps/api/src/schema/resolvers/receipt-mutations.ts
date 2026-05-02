import { GraphQLError } from "graphql";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import type { Context } from "../../context.js";
import { createPresignedUpload } from "../../s3.js";
import { publishBillUpdate } from "../../pubsub.js";
import { publishReceiptUploaded } from "../../sqs.js";
import {
  ApplyReceiptItemInputSchema,
  ItemShareInputSchema,
  ReceiptUploadInputSchema,
} from "../inputs.js";
import { requireBillAccess, requireBillOpen, validateShareParticipants } from "../guards.js";

type ItemShareInput = z.infer<typeof ItemShareInputSchema>;
type ApplyReceiptItemInput = z.infer<typeof ApplyReceiptItemInputSchema>;

export const receiptMutations = {
  createReceiptUpload: async (
    _parent: unknown,
    { billId, contentType }: { billId: string; contentType: string },
    ctx: Context,
  ) => {
    const data = ReceiptUploadInputSchema.parse({ billId, contentType });
    const { bill } = await requireBillOpen(data.billId, ctx);

    const key = `receipts/${bill.id}/${randomUUID()}`;
    const { url } = await createPresignedUpload(key, data.contentType, ctx.env.S3_PRESIGN_EXPIRES);

    await ctx.prisma.bill.update({
      where: { id: bill.id },
      data: { receiptUrl: key },
    });

    await publishReceiptUploaded(bill.id, key);

    return { uploadUrl: url, objectKey: key };
  },

  applyReceiptItem: async (
    _parent: unknown,
    { input }: { input: ApplyReceiptItemInput },
    ctx: Context,
  ) => {
    const data = ApplyReceiptItemInputSchema.parse(input);
    const receiptItem = await ctx.prisma.receiptItem.findUnique({ where: { id: data.receiptItemId } });
    if (!receiptItem) {
      throw new GraphQLError("Receipt item not found", { extensions: { code: "NOT_FOUND" } });
    }

    await requireBillOpen(receiptItem.billId, ctx);
    await validateShareParticipants(receiptItem.billId, data.shares, ctx);

    const resolvedQuantity = data.quantityOverride ?? receiptItem.quantity;
    const resolvedUnitPriceCents = data.unitPriceCentsOverride ?? receiptItem.unitPriceCents;

    const item = await ctx.prisma.item.create({
      data: {
        billId: receiptItem.billId,
        name: receiptItem.name,
        unitPriceCents: resolvedUnitPriceCents,
        quantity: resolvedQuantity,
        shares: {
          create: data.shares.map((s: ItemShareInput) => ({
            participantId: s.participantId,
            shareWeight: s.shareWeight,
          })),
        },
      },
      include: { shares: true },
    });

    await ctx.prisma.receiptItem.update({
      where: { id: data.receiptItemId },
      data: { applied: true },
    });

    publishBillUpdate(receiptItem.billId, "ITEM_ADDED");
    return item;
  },

  dismissReceiptItem: async (_parent: unknown, { receiptItemId }: { receiptItemId: string }, ctx: Context) => {
    const receiptItem = await ctx.prisma.receiptItem.findUnique({ where: { id: receiptItemId } });
    if (!receiptItem) {
      throw new GraphQLError("Receipt item not found", { extensions: { code: "NOT_FOUND" } });
    }

    await requireBillAccess(receiptItem.billId, ctx);

    await ctx.prisma.receiptItem.update({
      where: { id: receiptItemId },
      data: { applied: true },
    });
    return true;
  },
};
