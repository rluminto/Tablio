-- Remove the paused receipt OCR feature from the demo schema.
DROP TABLE IF EXISTS "ReceiptItem";
DROP TYPE IF EXISTS "ReceiptItemSource";
ALTER TABLE "Bill" DROP COLUMN IF EXISTS "receiptUrl";
