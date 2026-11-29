# Receipt extraction benchmark

Model `gemini-3.1-flash-lite` · 2026-11-28T03:33:33.397Z

| Measure | Result |
| --- | --- |
| Exact extraction against ground truth | 11/12 |
| Exactly reconciled | 9/12 |
| Correct review status | 11/12 |
| Exact line accuracy | 91.2% |
| Exact money and currency field accuracy | 91.7% |
| P50 / P95 extraction latency | 4298 / 25019 ms |
| Mean estimated cost | $0.000618 per scan with reported usage (11) |
| Failed attempts | 1 |

Latency includes the provider request and validation. Cost uses the provider’s standard paid token rates and reported usage. Actual billing depends on the API project’s tier.
This small synthetic set measures these fixtures. It is a starting point for testing photographed receipts.

| Fixture | Status | Exact extraction | Exact reconciliation | Latency |
| --- | --- | --- | --- | --- |
| dinner | VERIFIED | Yes | Yes | 2315 ms |
| coffee | VERIFIED | Yes | Yes | 24623 ms |
| grocery-promo | FAILED | No | No | 25019 ms |
| two-coupons | VERIFIED | Yes | Yes | 6056 ms |
| one-cent-off | NEEDS_REVIEW | Yes | No | 4150 ms |
| large-order | VERIFIED | Yes | Yes | 4298 ms |
| euro-comma | VERIFIED | Yes | Yes | 8974 ms |
| weighted-produce | VERIFIED | Yes | Yes | 5439 ms |
| duplicate-lines | VERIFIED | Yes | Yes | 3576 ms |
| cropped-total | NEEDS_REVIEW | Yes | No | 4005 ms |
| faded-scan | VERIFIED | Yes | Yes | 4725 ms |
| complimentary | VERIFIED | Yes | Yes | 4274 ms |
