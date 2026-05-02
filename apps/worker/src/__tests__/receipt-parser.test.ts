import { describe, it, expect } from "vitest";
import { parseReceiptText } from "../receipt-parser.js";

describe("parseReceiptText", () => {
  // ── Quantity prefix pattern ────────────────────────────

  it("parses '2x Item $4.50' format", () => {
    const items = parseReceiptText("2x Coffee $4.50");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      name: "Coffee",
      unitPriceCents: 225, // $4.50 / 2
      quantity: 2,
    });
  });

  it("parses '3 x Item $12.00' with spaces", () => {
    const items = parseReceiptText("3 x Iced Latte $12.00");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      name: "Iced Latte",
      unitPriceCents: 400,
      quantity: 3,
    });
  });

  // ── Quantity middle pattern ────────────────────────────

  it("parses 'Item  qty  $price' format", () => {
    const items = parseReceiptText("Burger Deluxe  2  $25.98");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      name: "Burger Deluxe",
      unitPriceCents: 1299,
      quantity: 2,
    });
  });

  // ── Simple price pattern ───────────────────────────────

  it("parses 'Item $price' with quantity=1", () => {
    const items = parseReceiptText("Caesar Salad $12.99");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      name: "Caesar Salad",
      unitPriceCents: 1299,
      quantity: 1,
    });
  });

  it("parses price without dollar sign", () => {
    const items = parseReceiptText("Coffee 4.50");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      name: "Coffee",
      unitPriceCents: 450,
      quantity: 1,
    });
  });

  it("parses comma-decimal prices (European format)", () => {
    const items = parseReceiptText("Espresso $3,50");
    expect(items).toHaveLength(1);
    expect(items[0].unitPriceCents).toBe(350);
  });

  // ── Dot leaders ────────────────────────────────────────

  it("handles dot-leader formatting", () => {
    const items = parseReceiptText("Coffee Latte .............. $4.50");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      name: "Coffee Latte",
      unitPriceCents: 450,
      quantity: 1,
    });
  });

  // ── Multi-line receipts ────────────────────────────────

  it("extracts multiple items from a full receipt", () => {
    const receipt = `
      RESTAURANT ABC
      123 Main St
      Date: 01/15/2026
      Server: John
      -------------------
      2x Espresso $7.00
      Caesar Salad $12.99
      Grilled Salmon $24.50
      -------------------
      Subtotal $44.49
      Tax $3.56
      Total $48.05
      Thank you!
    `;
    const items = parseReceiptText(receipt);
    expect(items).toHaveLength(3);
    expect(items.map((i) => i.name)).toEqual(["Espresso", "Caesar Salad", "Grilled Salmon"]);
  });

  // ── Skip non-item lines ────────────────────────────────

  it("skips totals, tax, and payment lines", () => {
    const receipt = `
      Coffee $4.50
      Subtotal $4.50
      Tax $0.36
      Total $4.86
      Visa *1234
      Thank you for visiting!
    `;
    const items = parseReceiptText(receipt);
    expect(items).toHaveLength(1);
    expect(items[0].name).toBe("Coffee");
  });

  it("skips date and time lines", () => {
    const receipt = `
      01/15/2026
      14:30
      Latte $5.00
    `;
    const items = parseReceiptText(receipt);
    expect(items).toHaveLength(1);
    expect(items[0].name).toBe("Latte");
  });

  it("skips separator lines", () => {
    const receipt = `
      ==================
      Muffin $3.50
      ------------------
    `;
    const items = parseReceiptText(receipt);
    expect(items).toHaveLength(1);
  });

  // ── De-duplication ─────────────────────────────────────

  it("de-duplicates near-identical items", () => {
    const receipt = `
      Coffee $4.50
      Coffee $4.50
    `;
    const items = parseReceiptText(receipt);
    expect(items).toHaveLength(1);
  });

  it("keeps items that differ in price", () => {
    const receipt = `
      Coffee $4.50
      Coffee $5.00
    `;
    const items = parseReceiptText(receipt);
    expect(items).toHaveLength(2);
  });

  // ── Edge cases ─────────────────────────────────────────

  it("returns empty array for empty input", () => {
    expect(parseReceiptText("")).toEqual([]);
  });

  it("returns empty array for non-receipt text", () => {
    const items = parseReceiptText("Hello world\nThis is not a receipt");
    expect(items).toEqual([]);
  });

  it("handles OCR artifacts in item names", () => {
    const items = parseReceiptText("C#offee** $4.50");
    expect(items).toHaveLength(1);
    expect(items[0].name).toBe("Coffee");
  });

  it("rejects unreasonably high prices (> $999.99)", () => {
    const items = parseReceiptText("Mystery Item 1234.56");
    expect(items).toEqual([]);
  });
});
