export const typeDefs = /* GraphQL */ `
  scalar DateTime

  enum BillStatus {
    DRAFT
    OPEN
    FINALIZED
  }

  enum RoundingStrategy {
    CENT
    NICKEL
    DOLLAR
  }

  enum AdjustmentType {
    TAX
    TIP
    DISCOUNT
  }

  enum AdjustmentAllocation {
    EVEN
    SUBTOTAL
    CUSTOM
  }

  enum GroupRole {
    OWNER
    ADMIN
    MEMBER
  }

  type Health {
    ok: Boolean!
    now: DateTime!
  }

  type User {
    id: ID!
    email: String!
    name: String
    createdAt: DateTime!
  }

  type Group {
    id: ID!
    name: String!
    ownerId: ID!
    owner: User!
    members: [GroupMember!]!
    bills: [Bill!]!
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type GroupMember {
    id: ID!
    groupId: ID!
    userId: ID!
    role: GroupRole!
    displayName: String
    user: User!
    createdAt: DateTime!
  }

  type AuthPayload {
    token: String!
    user: User!
  }

  type BillParticipant {
    id: ID!
    billId: ID!
    userId: ID
    displayName: String!
    weight: Float!
    confirmedAt: DateTime
  }

  type ItemShare {
    id: ID!
    itemId: ID!
    participantId: ID!
    shareWeight: Float!
    participant: BillParticipant!
  }

  type Item {
    id: ID!
    billId: ID!
    name: String!
    unitPriceCents: Int!
    quantity: Int!
    shares: [ItemShare!]!
  }

  type Adjustment {
    id: ID!
    billId: ID!
    type: AdjustmentType!
    amountCents: Int!
    allocation: AdjustmentAllocation!
  }

  type Settlement {
    id: ID!
    billId: ID!
    fromParticipantId: ID!
    toParticipantId: ID!
    amountCents: Int!
    from: BillParticipant!
    to: BillParticipant!
  }

  type Bill {
    id: ID!
    title: String!
    currency: String!
    status: BillStatus!
    roundingStrategy: RoundingStrategy!
    receiptUrl: String
    createdAt: DateTime!
    updatedAt: DateTime!
    participants: [BillParticipant!]!
    items: [Item!]!
    adjustments: [Adjustment!]!
    settlements: [Settlement!]!
    payerParticipantId: ID
    myShareCents: Int
  }

  input CreateBillInput {
    title: String!
    currency: String!
    groupId: ID
    roundingStrategy: RoundingStrategy = CENT
    creatorUserId: ID
    creatorDisplayName: String
  }

  input SignUpInput {
    email: String!
    password: String!
    name: String
  }

  input SignInInput {
    email: String!
    password: String!
  }

  input CreateGroupInput {
    name: String!
  }

  input AddGroupMemberInput {
    groupId: ID!
    displayName: String!
    role: GroupRole = MEMBER
  }

  input RemoveGroupMemberInput {
    groupId: ID!
    memberId: ID!
  }

  input JoinBillInput {
    billId: ID!
    displayName: String!
  }

  input ItemShareInput {
    participantId: ID!
    shareWeight: Float!
  }

  input AddItemInput {
    billId: ID!
    name: String!
    unitPriceCents: Int!
    quantity: Int = 1
    shares: [ItemShareInput!]!
  }

  input SetItemParticipantsInput {
    itemId: ID!
    shares: [ItemShareInput!]!
  }

  input AdjustmentInput {
    type: AdjustmentType!
    amountCents: Int!
    allocation: AdjustmentAllocation!
  }

  input SetAdjustmentsInput {
    billId: ID!
    adjustments: [AdjustmentInput!]!
  }

  type ReceiptUpload {
    uploadUrl: String!
    objectKey: String!
  }

  enum FriendStatus {
    PENDING
    ACCEPTED
    DECLINED
  }

  type Friend {
    id: ID!
    userId: ID!
    friendUserId: ID!
    status: FriendStatus!
    user: User!
    friend: User!
    createdAt: DateTime!
  }

  type BillUpdate {
    billId: ID!
    action: String!
    actorId: ID
  }

  type Presence {
    billId: ID!
    participantId: ID!
    displayName: String!
    isActive: Boolean!
    lastSeen: DateTime!
  }

  type ReceiptItem {
    id: ID!
    billId: ID!
    name: String!
    unitPriceCents: Int!
    quantity: Int!
    source: String!
    applied: Boolean!
    createdAt: DateTime!
  }

  input UpdateItemInput {
    itemId: ID!
    name: String
    unitPriceCents: Int
    quantity: Int
  }

  input SendFriendRequestInput {
    email: String!
  }

  input RespondFriendRequestInput {
    friendshipId: ID!
    accept: Boolean!
  }

  input ApplyReceiptItemInput {
    receiptItemId: ID!
    shares: [ItemShareInput!]!
    """Override the quantity detected by OCR (recalculates unit price from the original line total)"""
    quantityOverride: Int
    """Override the unit price in cents (use together with quantityOverride)"""
    unitPriceCentsOverride: Int
  }

  input UpdateBillInput {
    billId: ID!
    title: String
    currency: String
    roundingStrategy: RoundingStrategy
  }

  type Query {
    health: Health!
    bill(id: ID!): Bill
    bills(limit: Int, offset: Int): [Bill!]!
    groups: [Group!]!
    group(id: ID!): Group
    me: User
    friends: [Friend!]!
    pendingFriendRequests: [Friend!]!
    receiptItems(billId: ID!): [ReceiptItem!]!
  }

  type Mutation {
    signUp(input: SignUpInput!): AuthPayload!
    signIn(input: SignInInput!): AuthPayload!
    createGroup(input: CreateGroupInput!): Group!
    addGroupMember(input: AddGroupMemberInput!): GroupMember!
    removeGroupMember(input: RemoveGroupMemberInput!): Boolean!
    createBill(input: CreateBillInput!): Bill!
    updateBill(input: UpdateBillInput!): Bill!
    deleteBill(billId: ID!): Boolean!
    joinBill(input: JoinBillInput!): BillParticipant!
    removeParticipant(billId: ID!, participantId: ID!): Bill!
    addItem(input: AddItemInput!): Item!
    updateItem(input: UpdateItemInput!): Item!
    deleteItem(itemId: ID!): Boolean!
    setItemParticipants(input: SetItemParticipantsInput!): Item!
    setAdjustments(input: SetAdjustmentsInput!): [Adjustment!]!
    computeSettlement(billId: ID!): [Settlement!]!
    setPayer(billId: ID!, participantId: ID!): Bill!
    confirmParticipant(billId: ID!, participantId: ID!): BillParticipant!
    publishBill(billId: ID!): Bill!
    finalizeBill(billId: ID!): Bill!
    createReceiptUpload(billId: ID!, contentType: String!): ReceiptUpload!
    sendFriendRequest(input: SendFriendRequestInput!): Friend!
    respondFriendRequest(input: RespondFriendRequestInput!): Friend!
    removeFriend(friendshipId: ID!): Boolean!
    updatePresence(billId: ID!, participantId: ID!): Boolean!
    applyReceiptItem(input: ApplyReceiptItemInput!): Item!
    dismissReceiptItem(receiptItemId: ID!): Boolean!
  }

  type Subscription {
    billUpdated(billId: ID!): BillUpdate!
    presenceUpdated(billId: ID!): Presence!
  }
`;
