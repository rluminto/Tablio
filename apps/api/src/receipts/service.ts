import { randomUUID } from "node:crypto";
import type { Prisma, ReceiptScan } from "@prisma/client";
import { GraphQLError } from "graphql";
import { reconcileReceipt } from "@tablio/shared";
import type { Context } from "../context.js";
import { logger } from "../logger.js";
import { assertBillVersion, editBill, requireBillAccess } from "../schema/guards.js";
import { assertBillMoney, billSubtotal, saveBillMoneyEdit } from "../schema/settlements.js";
import { ReceiptDraftSchema, demoReceiptModel } from "./contract.js";
import { extractReceipt, receiptModel, type ReceiptImage } from "./extract.js";

const activeScanMs = 60_000;
const dayMs = 86_400_000;

function receiptError(message: string, code = "VALIDATION_ERROR") {
  return new GraphQLError(message, { extensions: { code } });
}

async function claimQuota(tx: Prisma.TransactionClient, scope: string, day: Date, limit: number) {
  const [claim] = await tx.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "ReceiptQuota" ("scope", "day", "count") VALUES (${scope}, ${day.toISOString().slice(0, 10)}::date, 1)
    ON CONFLICT ("scope", "day") DO UPDATE SET "count" = "ReceiptQuota"."count" + 1
    WHERE "ReceiptQuota"."count" < ${limit} RETURNING "count"
  `;
  return Boolean(claim);
}

export function receiptView(scan: ReceiptScan | null, now = Date.now()) {
  if (!scan) return null;
  const stale = scan.status === "PROCESSING" && now - scan.createdAt.getTime() >= activeScanMs;
  const parsed = ReceiptDraftSchema.safeParse(scan.extraction);
  return {
    id: scan.id,
    status: stale ? "FAILED" : scan.status,
    draft: parsed.success ? parsed.data : null,
    modelUsed: scan.modelUsed,
    isDemoExample: scan.modelUsed === demoReceiptModel,
    modelNeedsReview: scan.modelNeedsReview,
    latencyMs: scan.latencyMs,
    estimatedCostUsd: scan.estimatedCostUsd,
    subtotalDeltaCents: scan.subtotalDeltaCents,
    totalDeltaCents: scan.totalDeltaCents,
    errorCode: stale ? "TIMEOUT" : scan.errorCode,
    appliedAt: scan.appliedAt,
  };
}

export async function readReceiptReview(ctx: Context, billId: string) {
  const { bill } = await requireBillAccess(billId, ctx);
  const canScan = ctx.env.RECEIPT_GEMINI_API_KEY && bill.status !== "FINALIZED";
  const mode = !canScan ? "DISABLED" : ctx.env.RECEIPT_SCAN_MODE === "upload" ? "UPLOAD" : "SAMPLE";
  const scan = await ctx.prisma.receiptScan.findFirst({
    where: { billId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return { mode, latest: receiptView(scan) };
}

export async function scanReceipt(ctx: Context, billId: string, image: ReceiptImage) {
  const key = ctx.env.RECEIPT_GEMINI_API_KEY;
  if (!key) throw receiptError("Receipt scanning is unavailable.", "RECEIPT_UNAVAILABLE");
  const now = new Date();
  const day = new Date(Math.floor(now.getTime() / dayMs) * dayMs);
  const reserved = await editBill(ctx, billId, async (tx, bill, user) => {
    const active = await tx.receiptScan.findFirst({
      where: { billId, status: "PROCESSING", createdAt: { gt: new Date(now.getTime() - activeScanMs) } },
      select: { id: true },
    });
    if (active) throw receiptError("A receipt is already scanning for this bill.", "CONFLICT");
    if (!await claimQuota(tx, "all", day, ctx.env.RECEIPT_DAILY_LIMIT)) {
      throw receiptError("Today’s receipt scan limit has been reached. Try again tomorrow.", "RATE_LIMITED");
    }
    if (!await claimQuota(tx, `user:${user.id}`, day, user.isDemo ? 2 : 5)) {
      throw receiptError("You’ve used your receipt scans for today.", "RATE_LIMITED");
    }
    await tx.receiptQuota.deleteMany({ where: { day: { lt: new Date(day.getTime() - 7 * dayMs) } } });
    const scan = await tx.receiptScan.create({
      data: { billId, status: "PROCESSING", modelUsed: receiptModel, createdAt: now },
      select: { id: true },
    });
    return { scan, currency: bill.currency };
  });

  const { draft, ...metrics } = await extractReceipt(image, reserved.currency, key);
  const reconciliation = draft ? reconcileReceipt(draft, reserved.currency) : null;
  const { count } = await ctx.prisma.receiptScan.updateMany({
    where: { id: reserved.scan.id },
    data: {
      ...metrics,
      extraction: draft ? { ...draft, items: draft.items.map((item) => ({ ...item })) } : undefined,
      subtotalDeltaCents: reconciliation?.subtotalDeltaCents,
      totalDeltaCents: reconciliation?.totalDeltaCents,
    },
  });
  if (metrics.errorCode) logger.warn({ scanId: reserved.scan.id, code: metrics.errorCode }, "Receipt extraction failed");
  if (!count) throw receiptError("This bill is no longer available.", "NOT_FOUND");
  return reserved.scan.id;
}

export async function applyReceipt(
  ctx: Context,
  billId: string,
  scanId: string,
  input: unknown,
  expectedUpdatedAt: Date,
) {
  const draft = ReceiptDraftSchema.parse(input);
  return editBill(ctx, billId, async (tx, bill) => {
    assertBillVersion(bill, expectedUpdatedAt);
    const scan = await tx.receiptScan.findUnique({ where: { id: scanId, billId } });
    if (!scan || !scan.extraction || !["VERIFIED", "NEEDS_REVIEW"].includes(scan.status)) {
      throw receiptError("Scan a receipt before adding its items.");
    }
    if (scan.appliedAt) throw receiptError("This receipt has already been added.", "CONFLICT");
    if (!reconcileReceipt(draft, bill.currency).exact) {
      throw receiptError("Resolve the receipt differences before adding its items.");
    }
    if (!bill.participants.length) throw receiptError("Add a participant before importing receipt items.");

    const items = draft.items.flatMap(({ name, quantity, lineTotalCents }) => {
      if (!quantity || !lineTotalCents) return [];
      const regular = Number.isInteger(quantity) && lineTotalCents % quantity === 0;
      return [{
        id: randomUUID(),
        billId,
        name: (regular ? name : `${name} (qty ${quantity})`).slice(0, 120),
        quantity: regular ? quantity : 1,
        unitPriceCents: regular ? lineTotalCents / quantity : lineTotalCents,
      }];
    });
    if (!items.length) throw receiptError("At least one receipt item needs a positive amount.");

    const adjustments = [
      { type: "DISCOUNT", amountCents: draft.discountCents ?? 0 },
      { type: "TAX", amountCents: draft.taxCents ?? 0 },
      { type: "TIP", amountCents: draft.tipCents ?? 0 },
    ] as const;
    assertBillMoney(billSubtotal([...bill.items, ...items]), [...bill.adjustments, ...adjustments]);
    await tx.item.createMany({ data: items });
    await tx.itemShare.createMany({ data: items.flatMap(({ id }) =>
      bill.participants.map((participant) => ({ itemId: id, participantId: participant.id, shareWeight: 1 })),
    ) });
    for (const { type, amountCents } of adjustments) {
      if (!amountCents) continue;
      const existing = bill.adjustments.find((adjustment) => adjustment.type === type);
      if (existing) {
        await tx.adjustment.update({ where: { id: existing.id }, data: { amountCents: { increment: amountCents } } });
      } else {
        await tx.adjustment.create({ data: { billId, type, amountCents, allocation: "SUBTOTAL" } });
      }
    }
    await tx.receiptScan.update({ where: { id: scan.id }, data: { appliedAt: new Date() } });
    return saveBillMoneyEdit(tx, bill);
  });
}
