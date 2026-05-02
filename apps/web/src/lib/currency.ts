/**
 * Format a cent amount into a localized currency string.
 *
 * @param cents - The amount in cents (integer)
 * @param currency - ISO 4217 currency code (default: "USD")
 * @returns Formatted string, e.g. "$12.50"
 */
export function formatCurrency(cents: number, currency = "USD"): string {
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
