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

  it("retains duplicate lines and counts complimentary items without changing cents", () => {
    const items = [
      { name: "Tea", quantity: 1, lineTotalCents: 125 },
      { name: "Tea", quantity: 1, lineTotalCents: 125 },
      { name: "Water", quantity: 1, lineTotalCents: 0 },
    ];
    const result = reconcileReceipt({ ...receipt, items, discountCents: 0, subtotalCents: 250, totalCents: 306 }, "USD");
    expect(result).toMatchObject({ exact: true, lineSumCents: 250, subtotalDeltaCents: 0, totalDeltaCents: 0 });
  });

  it("keeps missing data distinct from a printed zero", () => {
    expect(reconcileReceipt({ ...receipt, taxCents: null, totalCents: 470 }, "USD")).toMatchObject({
      exact: false, subtotalDeltaCents: 0, totalDeltaCents: null,
    });
    expect(reconcileReceipt({ ...receipt, taxCents: 0, totalCents: 470 }, "USD").exact).toBe(true);
    expect(reconcileReceipt({ ...receipt, items: [{ ...receipt.items[0], quantity: null }] }, "USD")).toMatchObject({
      exact: false, hasMissingItems: true, subtotalDeltaCents: 0, totalDeltaCents: 0,
    });
  });
});
