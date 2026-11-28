import { describe, expect, it, vi } from "vitest";
import { extractReceipt, receiptModel } from "../receipts/extract.js";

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
    await expect(extractReceipt(image, "USD", "test", provider({ ...draft, totalCents: 549, needsReview: false })))
      .resolves.toMatchObject({ status: "NEEDS_REVIEW" });
    await expect(extractReceipt(image, "USD", "test", provider({ ...draft, needsReview: true })))
      .resolves.toMatchObject({ status: "NEEDS_REVIEW", modelNeedsReview: true });
  });

  it("rejects non-schema values and refuses to accept a truncated response", async () => {
    await expect(extractReceipt(image, "USD", "test", provider({ ...draft, totalCents: "5.50", needsReview: false })))
      .resolves.toMatchObject({ status: "FAILED", errorCode: "INVALID_OUTPUT" });
    await expect(extractReceipt(image, "USD", "test", provider({ ...draft, needsReview: false }, "MAX_TOKENS")))
      .resolves.toMatchObject({ status: "FAILED", outputTokens: 210 });
  });
});
