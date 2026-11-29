export const maxReceiptBytes = 2 * 1024 * 1024;
export const maxReceiptCents = 20_000_000;
export const maxReceiptLines = 40;
export const receiptMimeTypes = ["image/jpeg", "image/png", "image/webp"] as const;

export interface ReceiptLine {
  name: string;
  quantity: number | null;
  lineTotalCents: number | null;
}

export interface ReceiptDraft {
  currency: string | null;
  items: ReceiptLine[];
  discountCents: number | null;
  subtotalCents: number | null;
  taxCents: number | null;
  tipCents: number | null;
  totalCents: number | null;
}

export function reconcileReceipt(receipt: ReceiptDraft, billCurrency: string) {
  const amounts = receipt.items.map(({ lineTotalCents }) => lineTotalCents);
  const lineSumCents = amounts.every((amount) => amount !== null)
    ? amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0)
    : null;
  const { discountCents, subtotalCents, taxCents, tipCents, totalCents } = receipt;
  const subtotalDeltaCents = lineSumCents !== null && discountCents !== null && subtotalCents !== null
    ? lineSumCents - discountCents - subtotalCents
    : null;
  const totalDeltaCents = subtotalCents !== null && taxCents !== null && tipCents !== null && totalCents !== null
    ? subtotalCents + taxCents + tipCents - totalCents
    : null;
  const hasMissingItems = !receipt.items.length || receipt.items.some(
    ({ name, quantity, lineTotalCents }) => !name.trim() || quantity === null || lineTotalCents === null,
  );
  const currencyMatches = receipt.currency === billCurrency;

  return {
    lineSumCents,
    subtotalDeltaCents,
    totalDeltaCents,
    hasMissingItems,
    currencyMatches,
    exact: currencyMatches && !hasMissingItems && subtotalDeltaCents === 0 && totalDeltaCents === 0,
  };
}
