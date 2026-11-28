import { describe, expect, it } from "vitest";
import { reconcileReceipt, type ReceiptDraft } from "../receipt";

const receipt: ReceiptDraft = {
  currency: "USD",
  items: [{ name: "Apples", quantity: 1.5, lineTotalCents: 500 }],
  discountCents: 50,
  subtotalCents: 450,
  taxCents: 36,
  tipCents: 20,
  totalCents: 506,
};

describe("receipt reconciliation", () => {
  it("checks both cent equations", () => {
    expect(reconcileReceipt(receipt, "USD")).toMatchObject({ exact: true, subtotalDeltaCents: 0, totalDeltaCents: 0 });
    expect(reconcileReceipt({ ...receipt, subtotalCents: 451 }, "USD")).toMatchObject({
      exact: false, subtotalDeltaCents: -1, totalDeltaCents: 1,
    });
  });

  it("distinguishes unreadable amounts or a foreign currency from a verified receipt", () => {
    expect(reconcileReceipt({ ...receipt, totalCents: null }, "USD")).toMatchObject({ exact: false, totalDeltaCents: null });
    expect(reconcileReceipt(receipt, "EUR")).toMatchObject({ exact: false, currencyMatches: false });
  });
});
