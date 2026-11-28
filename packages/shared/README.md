# Shared

Pure TypeScript domain logic for bill splitting, shared across the API and web app.

## Modules

| Module | Description |
| --- | --- |
| `split.ts` | Compute per-participant subtotals from items, shares, and weights |
| `adjustments.ts` | Allocate tax/tip/discount proportionally by subtotal or evenly |
| `rounding.ts` | Round amounts to cent, nickel, or dollar with remainder handling |
| `settlement.ts` | Optimize settlements to minimize transfer count |
| `math.ts` | Integer math helpers |
| `types.ts` | Shared TypeScript type definitions |

## Tests

Run with:

```powershell
pnpm --filter @tablio/shared test
```
