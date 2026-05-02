import { logger } from "./logger.js";

export interface ParsedLineItem {
  name: string;
  unitPriceCents: number;
  quantity: number;
  confidence: number; // 0-1 indicating parse confidence
}

/**
 * Parse raw OCR text from a receipt into structured line items.
 *
 * Supports common receipt formats:
 *   "2x Coffee          $4.50"
 *   "Coffee        2   $9.00"
 *   "Coffee             $4.50"
 *   "COFFEE .............$4.50"
 *   "1  Coffee Latte     4.50"
 */
export function parseReceiptText(rawText: string): ParsedLineItem[] {
  const lines = rawText.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const items: ParsedLineItem[] = [];

  for (const line of lines) {
    const parsed = parseLine(line);
    if (parsed) {
      items.push(parsed);
    }
  }

  // De-duplicate near-identical items that OCR might produce
  return deduplicateItems(items);
}

// ── Line-level patterns ──────────────────────────────────

// Strip dot leaders: "Coffee ......... $4.50" → "Coffee   $4.50"
function cleanLine(line: string): string {
  return line.replace(/\.{2,}/g, "  ");
}

/**
 * Attempt to parse a single receipt line.
 * Returns null for header/footer/total lines that should be skipped.
 */
function parseLine(raw: string): ParsedLineItem | null {
  const line = cleanLine(raw);

  // Skip lines that are clearly not items
  if (isNonItemLine(line)) return null;

  // Try each pattern from most to least specific
  return (
    tryQuantityPrefixPattern(line) ??
    tryQuantityMiddlePattern(line) ??
    trySimplePricePattern(line) ??
    null
  );
}

// Lines to skip — totals, subtotals, tax, payment info, dates, etc.
const SKIP_PATTERNS = [
  /^(sub\s*)?total/i,
  /^(grand\s*)?total/i,
  /^tax\b/i,
  /^(sales\s*)?tax/i,
  /^tip\b/i,
  /^gratuity/i,
  /^service\s*charge/i,
  /^discount/i,
  /^balance/i,
  /^change\b/i,
  /^cash\b/i,
  /^card\b/i,
  /^visa\b/i,
  /^master/i,
  /^amex/i,
  /^payment/i,
  /^thank\s*you/i,
  /^receipt/i,
  /^order\s*#/i,
  /^table\b/i,
  /^server\b/i,
  /^cashier/i,
  /^date\b/i,
  /^time\b/i,
  /^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/, // Dates
  /^\d{1,2}:\d{2}/, // Times
  /^[-=*_]{3,}$/, // Separator lines
  /^#{3,}/, // Separator lines
  /^\s*$/,
];

function isNonItemLine(line: string): boolean {
  return SKIP_PATTERNS.some((p) => p.test(line));
}

/**
 * Pattern 1:  "2x Coffee Latte   $4.50"  or  "2 x Coffee $4.50"
 * Captures:   qty=2, name="Coffee Latte", price=4.50
 */
function tryQuantityPrefixPattern(line: string): ParsedLineItem | null {
  const match = line.match(
    /^(\d{1,3})\s*[xX×]\s+(.+?)\s+\$?\s*(\d{1,6}(?:[.,]\d{1,2})?)$/
  );
  if (!match) return null;

  const quantity = parseInt(match[1], 10);
  const name = cleanName(match[2]);
  const totalCents = dollarsToCents(match[3]);
  if (!name || totalCents <= 0 || quantity <= 0) return null;

  // Price on receipt is usually the line total (qty × unit), so derive unit price
  const unitPriceCents = Math.round(totalCents / quantity);
  return { name, unitPriceCents, quantity, confidence: 0.85 };
}

/**
 * Pattern 2:  "Coffee Latte   2   $9.00"  or  "Coffee   2  9.00"
 * Captures:   name="Coffee Latte", qty=2, price=9.00
 */
function tryQuantityMiddlePattern(line: string): ParsedLineItem | null {
  const match = line.match(
    /^(.+?)\s{2,}(\d{1,3})\s+\$?\s*(\d{1,6}(?:[.,]\d{1,2})?)$/
  );
  if (!match) return null;

  const name = cleanName(match[1]);
  const quantity = parseInt(match[2], 10);
  const totalCents = dollarsToCents(match[3]);
  if (!name || totalCents <= 0 || quantity <= 0 || quantity > 99) return null;

  const unitPriceCents = Math.round(totalCents / quantity);
  return { name, unitPriceCents, quantity, confidence: 0.75 };
}

/**
 * Pattern 3:  "Coffee Latte   $4.50"  or  "Coffee 4.50"
 * Captures:   name="Coffee Latte", price=4.50, qty=1
 */
function trySimplePricePattern(line: string): ParsedLineItem | null {
  const match = line.match(
    /^(.+?)\s+\$?\s*(\d{1,6}[.,]\d{2})$/
  );
  if (!match) return null;

  const name = cleanName(match[1]);
  const unitPriceCents = dollarsToCents(match[2]);
  if (!name || unitPriceCents <= 0) return null;

  // Sanity check: skip if price looks like a year or phone number
  if (unitPriceCents > 99999) return null; // > $999.99 unlikely for a single item

  return { name, unitPriceCents, quantity: 1, confidence: 0.65 };
}

// ── Helpers ──────────────────────────────────────────────

function cleanName(raw: string): string {
  return raw
    .replace(/[#*@]+/g, "")       // strip OCR artifacts
    .replace(/\s{2,}/g, " ")      // collapse whitespace
    .trim();
}

/** Convert "4.50" or "4,50" to 450 cents */
function dollarsToCents(str: string): number {
  const normalized = str.replace(",", ".");
  const dollars = parseFloat(normalized);
  if (isNaN(dollars) || dollars < 0) return 0;
  return Math.round(dollars * 100);
}

/** Remove near-duplicate items that OCR may produce from overlapping lines */
function deduplicateItems(items: ParsedLineItem[]): ParsedLineItem[] {
  const unique: ParsedLineItem[] = [];
  for (const item of items) {
    const isDup = unique.some(
      (u) =>
        u.name.toLowerCase() === item.name.toLowerCase() &&
        Math.abs(u.unitPriceCents - item.unitPriceCents) <= 5 &&
        u.quantity === item.quantity,
    );
    if (!isDup) {
      unique.push(item);
    }
  }
  return unique;
}
