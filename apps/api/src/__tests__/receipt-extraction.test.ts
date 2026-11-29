import { describe, expect, it, vi } from "vitest";
import { extractReceipt, receiptModel } from "../receipts/extract.js";
import { maxReceiptCents, maxReceiptLines } from "@tablio/shared";
import { ReceiptDraftSchema } from "../receipts/contract.js";

const draft = {
  currency: "USD",
  items: [{ name: "Tea", quantity: 2, lineTotalCents: 500 }],
  discountCents: 0,
  subtotalCents: 500,
  taxCents: 50,
  tipCents: 0,
  totalCents: 550,
};
const image = { bytes: Buffer.from("test image"), mime: "image/png" as const };

function provider(output: object, finishReason = "STOP") {
  return vi.fn<Parameters<typeof fetch>, ReturnType<typeof fetch>>().mockResolvedValue(Response.json({
    modelVersion: receiptModel,
    candidates: [{ finishReason, content: { parts: [{ text: JSON.stringify(output) }] } }],
    usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 200, thoughtsTokenCount: 10 },
  }));
}

describe("structured receipt extraction", () => {
  it("validates output and uses input, output, and thought tokens for cost", async () => {
    const result = await extractReceipt(image, "USD", "test", provider({ ...draft, needsReview: false }));
    expect(result).toMatchObject({ status: "VERIFIED", draft, inputTokens: 1000, outputTokens: 210 });
    expect(result.estimatedCostUsd).toBeCloseTo(0.000565);
  });

  it("requires review for discrepancies and model uncertainty", async () => {
    const send = provider({ ...draft, totalCents: 549, needsReview: false });
    await expect(extractReceipt(image, "USD", "test", send))
      .resolves.toMatchObject({ status: "NEEDS_REVIEW" });
    expect(send).toHaveBeenCalledTimes(1);
    await expect(extractReceipt(image, "USD", "test", provider({ ...draft, needsReview: true })))
      .resolves.toMatchObject({ status: "NEEDS_REVIEW", modelNeedsReview: true });
  });

  it("rejects non-schema values and refuses to accept a truncated response", async () => {
    await expect(extractReceipt(image, "USD", "test", provider({ ...draft, totalCents: "5.50", needsReview: false })))
      .resolves.toMatchObject({ status: "FAILED", errorCode: "INVALID_OUTPUT" });
    await expect(extractReceipt(image, "USD", "test", provider({ ...draft, needsReview: false }, "MAX_TOKENS")))
      .resolves.toMatchObject({ status: "FAILED", outputTokens: 210 });
  });

  it("surfaces provider rejection without retrying", async () => {
    const send = vi.fn<Parameters<typeof fetch>, ReturnType<typeof fetch>>()
      .mockResolvedValue(new Response(null, { status: 429 }));
    await expect(extractReceipt(image, "USD", "test", send)).resolves.toMatchObject({
      status: "FAILED", draft: null, errorCode: "PROVIDER",
    });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("reports a timeout without waiting for the production deadline", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValueOnce(AbortSignal.abort());
    try {
      const send = vi.fn<Parameters<typeof fetch>, ReturnType<typeof fetch>>()
        .mockImplementation(async (_input, init) => {
          init?.signal?.throwIfAborted();
          throw new Error("Expected an aborted request");
        });
      await expect(extractReceipt(image, "USD", "test", send)).resolves.toMatchObject({
        status: "FAILED", draft: null, errorCode: "TIMEOUT",
      });
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      timeout.mockRestore();
    }
  });
});

describe("receipt draft schema", () => {
  it("accepts null for unreadable amounts and decimal quantities", () => {
    const input = { ...draft, taxCents: null, items: [{ name: "Tea", quantity: 1.25, lineTotalCents: 500 }] };
    expect(ReceiptDraftSchema.parse(input)).toEqual(input);
  });

  it.each([-1, 1.5, maxReceiptCents + 1])("rejects invalid cents value %s", (totalCents) => {
    expect(ReceiptDraftSchema.safeParse({ ...draft, totalCents }).success).toBe(false);
  });

  it("rejects too many lines and undeclared fields on a line", () => {
    expect(ReceiptDraftSchema.safeParse({ ...draft, items: Array(maxReceiptLines + 1).fill(draft.items[0]) }).success)
      .toBe(false);
    expect(ReceiptDraftSchema.safeParse({ ...draft, items: [{ ...draft.items[0], unknownField: true }] }).success)
      .toBe(false);
  });
});
