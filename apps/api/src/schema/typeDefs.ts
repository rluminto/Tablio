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

  type AppCapabilities {
    accountEmailEnabled: Boolean!
    stagingMode: Boolean!
    demoEnabled: Boolean!
  }

  type User {
    id: ID!
    email: String!
    name: String
    emailVerified: Boolean!
    isDemo: Boolean!
    createdAt: DateTime!
  }

  enum GroupSort {
    RECENT_ACTIVITY
    NAME
    NEWEST
  }

  type Group {
    id: ID!
    name: String!
    ownerId: ID!
    owner: User!
    members: [GroupMember!]!
    bills(limit: Int): [Bill!]!
    memberCount: Int!
    lastActivityAt: DateTime!
    billCount: Int!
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
    createdAt: DateTime!
    updatedAt: DateTime!
    participants: [BillParticipant!]!
    items: [Item!]!
    adjustments: [Adjustment!]!
    settlements: [Settlement!]!
    payerParticipantId: ID
    createdBy: ID
    myShareCents: Int
    groupId: ID
    totalCents: Float!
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
    stagingCode: String
    email: String!
    password: String!
    name: String
  }

  input SignInInput {
    email: String!
    password: String!
  }

  input RequestPasswordResetInput {
    email: String!
  }

  input ResetPasswordInput {
    token: String!
    password: String!
  }

  input VerifyEmailInput {
    token: String!
  }

  input ClientErrorInput {
    message: String!
    stack: String
    componentStack: String
    url: String
    userAgent: String
    source: String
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
    expectedBillUpdatedAt: DateTime
  }

  input SetItemParticipantsInput {
    itemId: ID!
    shares: [ItemShareInput!]!
    expectedBillUpdatedAt: DateTime
  }

  input AdjustmentInput {
    type: AdjustmentType!
    amountCents: Int!
    allocation: AdjustmentAllocation!
  }

  input SetAdjustmentsInput {
    billId: ID!
    adjustments: [AdjustmentInput!]!
    expectedBillUpdatedAt: DateTime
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

  input UpdateItemInput {
    itemId: ID!
    name: String
    unitPriceCents: Int
    quantity: Int
    expectedBillUpdatedAt: DateTime
  }

  input SendFriendRequestInput {
    email: String!
  }

  input RespondFriendRequestInput {
    friendshipId: ID!
    accept: Boolean!
  }

  input UpdateBillInput {
    billId: ID!
    title: String
    currency: String
    roundingStrategy: RoundingStrategy
    expectedUpdatedAt: DateTime
  }

  enum ReceiptScanMode {
    DISABLED
    SAMPLE
    UPLOAD
  }

  enum ReceiptScanStatus {
    PROCESSING
    VERIFIED
    NEEDS_REVIEW
    FAILED
  }

  type ReceiptLine {
    name: String!
    quantity: Float
    lineTotalCents: Int
  }

  type ReceiptDraft {
    currency: String
    items: [ReceiptLine!]!
    discountCents: Int
    subtotalCents: Int
    taxCents: Int
    tipCents: Int
    totalCents: Int
  }

  type ReceiptScan {
    id: ID!
    status: ReceiptScanStatus!
    draft: ReceiptDraft
    modelUsed: String!
    isDemoExample: Boolean!
    modelNeedsReview: Boolean!
    latencyMs: Int
    estimatedCostUsd: Float
    subtotalDeltaCents: Int
    totalDeltaCents: Int
    errorCode: String
    appliedAt: DateTime
  }

  type ReceiptReview {
    mode: ReceiptScanMode!
    latest: ReceiptScan
  }

  enum DemoReceiptKind {
    BALANCED
    NEEDS_REVIEW
  }

  type DemoReceiptExample {
    id: ID!
    title: String!
    status: BillStatus!
    kind: DemoReceiptKind!
    applied: Boolean!
  }

  input ReceiptLineInput {
    name: String!
    quantity: Float
    lineTotalCents: Int
  }

  input ReceiptDraftInput {
    currency: String
    items: [ReceiptLineInput!]!
    discountCents: Int
    subtotalCents: Int
    taxCents: Int
    tipCents: Int
    totalCents: Int
  }

  type Query {
    demoReceiptExamples: [DemoReceiptExample!]!
    receiptReview(billId: ID!): ReceiptReview!
    health: Health!
    appCapabilities: AppCapabilities!
    bill(id: ID!): Bill
    bills(limit: Int, offset: Int, search: String, status: BillStatus, groupId: ID, oldestFirst: Boolean): [Bill!]!
    groups(limit: Int, offset: Int, search: String, sort: GroupSort): [Group!]!
    group(id: ID!): Group
    me: User
    friends: [Friend!]!
    pendingFriendRequests: [Friend!]!
  }

  type Mutation {
    applyReceipt(billId: ID!, scanId: ID!, receipt: ReceiptDraftInput!, expectedBillUpdatedAt: DateTime!): Boolean!
    startDemo: AuthPayload!
    signUp(input: SignUpInput!): AuthPayload!
    signIn(input: SignInInput!): AuthPayload!
    requestEmailVerification: Boolean!
    verifyEmail(input: VerifyEmailInput!): Boolean!
    requestPasswordReset(input: RequestPasswordResetInput!): Boolean!
    resetPassword(input: ResetPasswordInput!): Boolean!
    reportClientError(input: ClientErrorInput!): Boolean!
    createGroup(input: CreateGroupInput!): Group!
    addGroupMember(input: AddGroupMemberInput!): GroupMember!
    removeGroupMember(input: RemoveGroupMemberInput!): Boolean!
    createGroupInvite(groupId: ID!): String!
    joinGroup(code: String!): Group!
    createBill(input: CreateBillInput!): Bill!
    updateBill(input: UpdateBillInput!): Bill!
    deleteBill(billId: ID!): Boolean!
    joinBill(input: JoinBillInput!): BillParticipant!
    removeParticipant(billId: ID!, participantId: ID!): Bill!
    addItem(input: AddItemInput!): Item!
    updateItem(input: UpdateItemInput!): Item!
    deleteItem(itemId: ID!, expectedBillUpdatedAt: DateTime): Boolean!
    setItemParticipants(input: SetItemParticipantsInput!): Item!
    setAdjustments(input: SetAdjustmentsInput!): [Adjustment!]!
    computeSettlement(billId: ID!): [Settlement!]!
    setPayer(billId: ID!, participantId: ID!): Bill!
    confirmParticipant(billId: ID!, participantId: ID!): BillParticipant!
    publishBill(billId: ID!): Bill!
    finalizeBill(billId: ID!): Bill!
    sendFriendRequest(input: SendFriendRequestInput!): Friend!
    respondFriendRequest(input: RespondFriendRequestInput!): Friend!
    removeFriend(friendshipId: ID!): Boolean!
    updatePresence(billId: ID!, participantId: ID!, isActive: Boolean = true): Boolean!
  }

  type Subscription {
    billUpdated(billId: ID!): BillUpdate!
    presenceUpdated(billId: ID!): Presence!
  }
`;
