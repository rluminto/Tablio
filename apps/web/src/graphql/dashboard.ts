import { gql } from "@apollo/client";

export const BILLS_QUERY = gql`
  query Bills($limit: Int, $offset: Int, $search: String, $status: BillStatus, $groupId: ID, $oldestFirst: Boolean) {
    bills(limit: $limit, offset: $offset, search: $search, status: $status, groupId: $groupId, oldestFirst: $oldestFirst) {
      id
      title
      currency
      status
      createdAt
      groupId
      totalCents
    }
    groups {
      id
      name
      memberCount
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
