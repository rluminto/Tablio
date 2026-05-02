import { gql } from "@apollo/client";

export const HEALTH_QUERY = gql`
  query Health {
    health {
      ok
      now
    }
  }
`;

export const CREATE_BILL = gql`
  mutation CreateBill($input: CreateBillInput!) {
    createBill(input: $input) {
      id
      title
      currency
      status
      roundingStrategy
    }
  }
`;

export const JOIN_BILL = gql`
  mutation JoinBill($input: JoinBillInput!) {
    joinBill(input: $input) {
      id
      billId
      displayName
    }
  }
`;

export const BILL_QUERY = gql`
  query Bill($id: ID!) {
    bill(id: $id) {
      id
      title
      status
      currency
      roundingStrategy
      receiptUrl
      participants {
        id
        displayName
        userId
        confirmedAt
      }
      items {
        id
        name
        quantity
        unitPriceCents
        shares {
          id
          participantId
          shareWeight
          participant {
            id
            displayName
          }
        }
      }
      adjustments {
        id
        type
        amountCents
        allocation
      }
      settlements {
        id
        fromParticipantId
        toParticipantId
        amountCents
        from {
          id
          displayName
        }
        to {
          id
          displayName
        }
      }
      payerParticipantId
    }
  }
`;

export const ADD_ITEM = gql`
  mutation AddItem($input: AddItemInput!) {
    addItem(input: $input) {
      id
      name
      quantity
    }
  }
`;

export const SET_ITEM_PARTICIPANTS = gql`
  mutation SetItemParticipants($input: SetItemParticipantsInput!) {
    setItemParticipants(input: $input) {
      id
    }
  }
`;

export const SET_ADJUSTMENTS = gql`
  mutation SetAdjustments($input: SetAdjustmentsInput!) {
    setAdjustments(input: $input) {
      id
    }
  }
`;

export const SET_PAYER = gql`
  mutation SetPayer($billId: ID!, $participantId: ID!) {
    setPayer(billId: $billId, participantId: $participantId) {
      id
      payerParticipantId
    }
  }
`;

export const COMPUTE_SETTLEMENT = gql`
  mutation ComputeSettlement($billId: ID!) {
    computeSettlement(billId: $billId) {
      id
      fromParticipantId
      toParticipantId
      amountCents
    }
  }
`;

export const CREATE_RECEIPT_UPLOAD = gql`
  mutation CreateReceiptUpload($billId: ID!, $contentType: String!) {
    createReceiptUpload(billId: $billId, contentType: $contentType) {
      uploadUrl
      objectKey
    }
  }
`;

export const REMOVE_PARTICIPANT = gql`
  mutation RemoveParticipant($billId: ID!, $participantId: ID!) {
    removeParticipant(billId: $billId, participantId: $participantId) {
      id
    }
  }
`;

export const UPDATE_ITEM = gql`
  mutation UpdateItem($input: UpdateItemInput!) {
    updateItem(input: $input) {
      id
      name
      unitPriceCents
      quantity
    }
  }
`;

export const DELETE_ITEM = gql`
  mutation DeleteItem($itemId: ID!) {
    deleteItem(itemId: $itemId)
  }
`;

export const UPDATE_BILL = gql`
  mutation UpdateBill($input: UpdateBillInput!) {
    updateBill(input: $input) {
      id
      title
      currency
      roundingStrategy
    }
  }
`;

export const DELETE_BILL = gql`
  mutation DeleteBill($billId: ID!) {
    deleteBill(billId: $billId)
  }
`;

export const CONFIRM_PARTICIPANT = gql`
  mutation ConfirmParticipant($billId: ID!, $participantId: ID!) {
    confirmParticipant(billId: $billId, participantId: $participantId) {
      id
      confirmedAt
    }
  }
`;

export const PUBLISH_BILL = gql`
  mutation PublishBill($billId: ID!) {
    publishBill(billId: $billId) {
      id
      status
    }
  }
`;
