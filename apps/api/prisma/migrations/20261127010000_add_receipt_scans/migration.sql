CREATE TYPE "ReceiptScanStatus" AS ENUM ('PROCESSING', 'VERIFIED', 'NEEDS_REVIEW', 'FAILED');

CREATE TABLE "ReceiptScan" (
    "id" TEXT NOT NULL,
    "billId" TEXT NOT NULL,
    "status" "ReceiptScanStatus" NOT NULL,
    "extraction" JSONB,
    "subtotalDeltaCents" INTEGER,
    "totalDeltaCents" INTEGER,
    "modelUsed" TEXT NOT NULL,
    "modelNeedsReview" BOOLEAN NOT NULL DEFAULT false,
    "latencyMs" INTEGER,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "estimatedCostUsd" DOUBLE PRECISION,
    "errorCode" TEXT,
    "appliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReceiptScan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReceiptQuota" (
    "scope" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL,
    CONSTRAINT "ReceiptQuota_pkey" PRIMARY KEY ("scope", "day")
);

CREATE INDEX "ReceiptScan_billId_createdAt_idx" ON "ReceiptScan"("billId", "createdAt");
CREATE INDEX "ReceiptQuota_day_idx" ON "ReceiptQuota"("day");
ALTER TABLE "ReceiptScan" ADD CONSTRAINT "ReceiptScan_billId_fkey"
    FOREIGN KEY ("billId") REFERENCES "Bill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
