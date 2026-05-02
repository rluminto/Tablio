import { gql } from "@apollo/client";

export const BILLS_QUERY = gql`
  query Bills($limit: Int) {
    bills(limit: $limit) {
      id
      title
      currency
      status
      roundingStrategy
      createdAt
      payerParticipantId
      myShareCents
      participants {
        id
        displayName
        userId
        confirmedAt
      }
      settlements {
        id
        fromParticipantId
        toParticipantId
        amountCents
      }
    }
    groups {
      id
      name
      members {
        id
        displayName
        userId
        user {
          id
          name
        }
      }
    }
    me {
      id
      email
      name
    }
  }
`;

export const FINALIZE_BILL = gql`
  mutation FinalizeBill($billId: ID!) {
    finalizeBill(billId: $billId) {
      id
      status
    }
  }
`;

export const RECEIPT_ITEMS_QUERY = gql`
  query ReceiptItems($billId: ID!) {
    receiptItems(billId: $billId) {
      id
      billId
      name
      unitPriceCents
      quantity
      source
      applied
      createdAt
    }
  }
`;

export const APPLY_RECEIPT_ITEM = gql`
  mutation ApplyReceiptItem($input: ApplyReceiptItemInput!) {
    applyReceiptItem(input: $input) {
      id
      name
      unitPriceCents
      quantity
    }
  }
`;

export const DISMISS_RECEIPT_ITEM = gql`
  mutation DismissReceiptItem($receiptItemId: ID!) {
    dismissReceiptItem(receiptItemId: $receiptItemId)
  }
`;
