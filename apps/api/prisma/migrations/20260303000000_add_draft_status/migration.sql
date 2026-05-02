-- AddValue: Add DRAFT to BillStatus enum (must come before OPEN)
ALTER TYPE "BillStatus" ADD VALUE 'DRAFT' BEFORE 'OPEN';

-- NOTE: default change is moved to a separate migration to avoid
-- unsafe use of the new enum value inside the same transaction.

