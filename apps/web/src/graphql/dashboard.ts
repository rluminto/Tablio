import { gql } from "@apollo/client";

export const BILLS_QUERY = gql`
  query Bills($limit: Int, $offset: Int) {
    bills(limit: $limit, offset: $offset) {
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
      emailVerified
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

export const DEMO_RECEIPT_EXAMPLES = gql`
  query DemoReceiptExamples {
    demoReceiptExamples { id title status kind applied }
  }
`;
