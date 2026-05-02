# Shared

Pure TypeScript domain logic for bill splitting, shared across API, web, and worker.

## Modules

| Module | Description |
|--------|-------------|
| `split.ts` | Compute per-participant subtotals from items, shares, and weights |
| `adjustments.ts` | Allocate tax/tip/discount proportionally by subtotal or evenly |
| `rounding.ts` | Round amounts to cent, nickel, or dollar with remainder handling |
| `settlement.ts` | Optimize settlements to minimize transfer count (greedy balance matching) |
| `math.ts` | Integer math helpers (percentage, proportional allocation) |
| `types.ts` | Shared TypeScript type definitions |

## Tests

37 unit tests covering all modules — run with `pnpm --filter @tablio/shared test`.
