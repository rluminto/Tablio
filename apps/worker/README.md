# Worker

SQS-driven background worker for receipt OCR processing using Tesseract.js.

## Pipeline

1. Long-polls SQS for `RECEIPT_UPLOADED` messages (graceful shutdown via AbortController)
2. Downloads receipt image from S3
3. Preprocesses with sharp: greyscale → normalize → sharpen → threshold binarize
4. Runs Tesseract.js OCR to extract text
5. Parses receipt text into structured line items (name, quantity, price)
6. Saves `ReceiptItem` rows to database for user review in the web UI

## Env

Copy `.env.example` to `.env` and adjust:

```
SQS_QUEUE_URL=http://localhost:4566/000000000000/receipt-processing
S3_BUCKET=tablio-receipts
S3_REGION=us-east-1
S3_ENDPOINT=http://localhost:4566
DATABASE_URL=postgresql://tablio:tablio@localhost:5435/tablio
```

## Commands

- `pnpm install`
- `pnpm --filter @tablio/worker dev`
- `pnpm --filter @tablio/worker test` (17 tests)

## Notes

- Structured logging with pino
- Graceful shutdown on SIGTERM/SIGINT
- Receipt parser handles varied receipt formats (quantity prefixes, weight-based items, multi-line entries)
