-- AlterTable: New bills default to DRAFT so users fill them out before publishing
ALTER TABLE "Bill" ALTER COLUMN "status" SET DEFAULT 'DRAFT'::"BillStatus";
