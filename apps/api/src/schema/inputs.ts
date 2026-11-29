import { z } from "zod";

const DateTimeInputSchema = z.preprocess((value) => {
  if (typeof value === "string" || value instanceof Date) {
    return new Date(value);
  }
  return value;
}, z.date());

const trimmedString = (max: number) =>
  z
    .string()
    .trim()
    .transform((value) => value.slice(0, max));

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .transform((value) => value.slice(0, max))
    .optional();

export const CreateBillInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  currency: z.string().trim().regex(/^[A-Za-z]{3}$/).transform((value) => value.toUpperCase()),
  groupId: z.string().min(1).nullish(),
  roundingStrategy: z.enum(["CENT", "NICKEL", "DOLLAR"]).optional(),
  creatorUserId: z.string().nullish(),
  creatorDisplayName: z.string().trim().min(1).max(80).nullish(),
});

export const JoinBillInputSchema = z.object({
  billId: z.string().min(1),
  displayName: z.string().trim().min(1).max(80),
});

export const ItemShareInputSchema = z.object({
  participantId: z.string().min(1),
  shareWeight: z.number().finite().positive(),
});

export const AddItemInputSchema = z.object({
  billId: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  unitPriceCents: z.number().int().positive(),
  quantity: z.number().int().positive().default(1),
  shares: z.array(ItemShareInputSchema),
  expectedBillUpdatedAt: DateTimeInputSchema.optional(),
});

export const SetItemParticipantsInputSchema = z.object({
  itemId: z.string().min(1),
  shares: z.array(ItemShareInputSchema),
  expectedBillUpdatedAt: DateTimeInputSchema.optional(),
});

export const AdjustmentInputSchema = z.object({
  type: z.enum(["TAX", "TIP", "DISCOUNT"]),
  amountCents: z.number().int().nonnegative(),
  allocation: z.enum(["EVEN", "SUBTOTAL", "CUSTOM"]),
});

export const SetAdjustmentsInputSchema = z.object({
  billId: z.string().min(1),
  adjustments: z.array(AdjustmentInputSchema),
  expectedBillUpdatedAt: DateTimeInputSchema.optional(),
});

export const SetPayerInputSchema = z.object({
  billId: z.string().min(1),
  participantId: z.string().min(1),
});

export const BillIdSchema = z.object({ billId: z.string().min(1) });

export const QueryPaginationSchema = z.object({
  limit: z.number().int().min(1).max(100).default(24),
  offset: z.number().int().min(0).default(0),
});

export const ConfirmParticipantInputSchema = z.object({
  billId: z.string().min(1),
  participantId: z.string().min(1),
});

export const SignUpInputSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
  name: z.string().trim().min(1).max(80).nullish(),
  stagingCode: z.string().trim().max(256).nullish(),
});

export const SignInInputSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const RequestPasswordResetInputSchema = z.object({
  email: z.string().trim().email(),
});

export const ResetPasswordInputSchema = z.object({
  token: z.string().trim().min(32),
  password: z.string().min(8),
});

export const VerifyEmailInputSchema = z.object({
  token: z.string().trim().min(32),
});

export const ClientErrorInputSchema = z.object({
  message: trimmedString(500).pipe(z.string().min(1)),
  stack: optionalTrimmedString(8_000),
  componentStack: optionalTrimmedString(8_000),
  url: optionalTrimmedString(2_000),
  userAgent: optionalTrimmedString(500),
  source: optionalTrimmedString(100),
});

export const CreateGroupInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export const AddGroupMemberInputSchema = z.object({
  groupId: z.string().min(1),
  displayName: z.string().trim().min(1).max(80),
  role: z.enum(["OWNER", "ADMIN", "MEMBER"]).default("MEMBER"),
});

export const RemoveGroupMemberInputSchema = z.object({
  groupId: z.string().min(1),
  memberId: z.string().min(1),
});

export const GroupInviteCodeSchema = z.string().trim().regex(/^[A-Za-z0-9_-]{43}$/, "Enter a valid invite code");

// --- Bill item update ---

export const UpdateItemInputSchema = z.object({
  itemId: z.string().min(1),
  name: z.string().trim().min(1).max(120).optional(),
  unitPriceCents: z.number().int().positive().optional(),
  quantity: z.number().int().positive().optional(),
  expectedBillUpdatedAt: DateTimeInputSchema.optional(),
});

// --- Friends ---

export const UpdateBillInputSchema = z.object({
  billId: z.string().min(1),
  title: z.string().trim().min(1).max(120).optional(),
  currency: z.string().trim().regex(/^[A-Za-z]{3}$/).transform((value) => value.toUpperCase()).optional(),
  roundingStrategy: z.enum(["CENT", "NICKEL", "DOLLAR"]).optional(),
  expectedUpdatedAt: DateTimeInputSchema.optional(),
});

export const SendFriendRequestInputSchema = z.object({
  email: z.string().trim().email(),
});

export const RespondFriendRequestInputSchema = z.object({
  friendshipId: z.string().min(1),
  accept: z.boolean(),
});
