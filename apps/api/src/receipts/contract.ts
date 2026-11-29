import { z } from "zod";
import { maxReceiptCents, maxReceiptLines, receiptMimeTypes } from "@tablio/shared";

export type ReceiptMimeType = typeof receiptMimeTypes[number];
export const demoReceiptModel = "demo-fixture";

const cents = z.number().int().nonnegative().max(maxReceiptCents).nullable();
const line = z.strictObject({
  name: z.string().trim().min(1).max(100),
  quantity: z.number().positive().max(10_000).nullable(),
  lineTotalCents: cents,
});

export const ReceiptDraftSchema = z.strictObject({
  currency: z.string().regex(/^[A-Z]{3}$/).nullable(),
  items: z.array(line).max(maxReceiptLines),
  discountCents: cents,
  subtotalCents: cents,
  taxCents: cents,
  tipCents: cents,
  totalCents: cents,
});

export const ExtractionSchema = ReceiptDraftSchema.extend({
  needsReview: z.boolean(),
});

export const receiptOutputSchema = z.toJSONSchema(ExtractionSchema, { target: "draft-2020-12" });

export function matchesReceiptMime(image: Buffer, mime: ReceiptMimeType) {
  if (mime === "image/jpeg") return image.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  if (mime === "image/png") return image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return image.subarray(0, 4).toString("ascii") === "RIFF" && image.subarray(8, 12).toString("ascii") === "WEBP";
}
