export const DEFAULT_CURRENCY = "USD";

export const SUPPORTED_CURRENCIES = [
  { code: "USD", label: "US Dollar", symbol: "$" },
  { code: "EUR", label: "Euro", symbol: "€" },
  { code: "GBP", label: "British Pound", symbol: "£" },
  { code: "CAD", label: "Canadian Dollar", symbol: "$" },
  { code: "AUD", label: "Australian Dollar", symbol: "$" },
  { code: "JPY", label: "Japanese Yen", symbol: "¥" },
] as const;

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number]["code"];

export function parseMoneyCents(value: string) {
  const normalized = value.trim();
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(normalized)) return Number.NaN;
  const [whole, fraction = ""] = normalized.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents <= 2_147_483_647 ? cents : Number.NaN;
}

/**
 * Format a cent amount into a localized currency string.
 *
 * @param cents - The amount in cents (integer)
 * @param currency - ISO 4217 currency code (default: "USD")
 * @returns Formatted string, e.g. "$12.50"
 */
export function formatCurrency(cents: number, currency = DEFAULT_CURRENCY): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(cents / 100);
  } catch {
    // Fallback for unknown currency codes
    return `${currency} ${(cents / 100).toFixed(2)}`;
  }
}
