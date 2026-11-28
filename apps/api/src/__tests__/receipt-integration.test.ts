import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, it, vi } from "vitest";
import type { Context } from "../context.js";
import { env } from "../env.js";
import { createLoaders } from "../loaders.js";
import { extractReceipt } from "../receipts/extract.js";
import { applyReceipt, readReceiptReview, scanReceipt } from "../receipts/service.js";
import { billMutations } from "../schema/resolvers/bill-mutations.js";
import { describeWithDatabase } from "./db-test.js";

vi.mock("../receipts/extract.js", async (original) => ({
  ...await original<typeof import("../receipts/extract.js")>(),
  extractReceipt: vi.fn(),
}));

const prisma = new PrismaClient();
const draft = {
  currency: "USD",
  items: [{ name: "Apples", quantity: 1.35, lineTotalCents: 447 }],
  discountCents: 0,
  subtotalCents: 447,
  taxCents: 30,
  tipCents: 0,
  totalCents: 477,
};

describeWithDatabase("receipt scan and import", () => {
  it("retains scan metadata, imports once, and enforces the demo allowance", async () => {
    const user = await prisma.user.create({ data: { email: `receipt-test-${randomUUID()}@example.com` } });
    const ctx: Context = {
      prisma, loaders: createLoaders(prisma), user: { ...user, isDemo: true },
      env: { ...env, RECEIPT_GEMINI_API_KEY: "test", RECEIPT_DAILY_LIMIT: 100 },
    };
    const provider = vi.mocked(extractReceipt).mockResolvedValue({
      draft: { ...draft, totalCents: 478 },
      status: "NEEDS_REVIEW", modelNeedsReview: false, modelUsed: "test-model",
      latencyMs: 150, inputTokens: 100, outputTokens: 50, estimatedCostUsd: 0.0001, errorCode: null,
    });
    const bill = await billMutations.createBill(null, { input: { title: "Receipt test", currency: "USD" } }, ctx);
    const image = { bytes: Buffer.alloc(0), mime: "image/png" as const };
    try {
      const scanId = await scanReceipt(ctx, bill.id, image);
      await expect(readReceiptReview(ctx, bill.id)).resolves.toMatchObject({
        latest: { status: "NEEDS_REVIEW", totalDeltaCents: -1, modelUsed: "test-model", latencyMs: 150 },
      });
      await expect(applyReceipt(ctx, bill.id, scanId, { ...draft, totalCents: 478 }, bill.updatedAt))
        .rejects.toThrow("Resolve the receipt differences");
      const imported = await applyReceipt(ctx, bill.id, scanId, draft, bill.updatedAt);
      expect(imported.items).toMatchObject([{ name: "Apples (qty 1.35)", quantity: 1, unitPriceCents: 447 }]);
      expect(imported.adjustments).toMatchObject([{ type: "TAX", amountCents: 30 }]);
      await expect(applyReceipt(ctx, bill.id, scanId, draft, imported.updatedAt)).rejects.toThrow("already been added");
      await scanReceipt(ctx, bill.id, image);
      await expect(scanReceipt(ctx, bill.id, image)).rejects.toThrow("used your receipt scans");
      expect(provider).toHaveBeenCalledTimes(2);
    } finally {
      await billMutations.deleteBill(null, { billId: bill.id }, ctx);
      await prisma.receiptQuota.deleteMany({ where: { scope: `user:${user.id}` } });
      await prisma.user.delete({ where: { id: user.id } });
      await prisma.$disconnect();
    }
  });
});
