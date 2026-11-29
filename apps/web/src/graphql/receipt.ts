import { gql } from "@apollo/client";

export const RECEIPT_REVIEW = gql`
  query ReceiptReview($billId: ID!) {
    receiptReview(billId: $billId) {
      mode
      latest {
        id
        status
        isDemoExample
        modelNeedsReview
        errorCode
        appliedAt
        draft {
          currency
          items { name quantity lineTotalCents }
          discountCents
          subtotalCents
          taxCents
          tipCents
          totalCents
        }
      }
    }
  }
`;

export const APPLY_RECEIPT = gql`
  mutation ApplyReceipt($billId: ID!, $scanId: ID!, $receipt: ReceiptDraftInput!, $expectedBillUpdatedAt: DateTime!) {
    applyReceipt(billId: $billId, scanId: $scanId, receipt: $receipt, expectedBillUpdatedAt: $expectedBillUpdatedAt)
  }
`;
