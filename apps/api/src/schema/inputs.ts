import { z } from "zod";

export const CreateBillInputSchema = z.object({
  title: z.string().trim().min(1),
  currency: z.string().trim().min(1),
  groupId: z.string().optional(),
  roundingStrategy: z.enum(["CENT", "NICKEL", "DOLLAR"]).optional(),
  creatorUserId: z.string().optional(),
  creatorDisplayName: z.string().trim().min(1).max(80).optional(),
});

export const JoinBillInputSchema = z.object({
  billId: z.string().min(1),
  displayName: z.string().trim().min(1).max(80),
});

export const ItemShareInputSchema = z.object({
  participantId: z.string().min(1),
  shareWeight: z.number().positive(),
});

export const AddItemInputSchema = z.object({
  billId: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  unitPriceCents: z.number().int().positive(),
  quantity: z.number().int().positive().default(1),
  shares: z.array(ItemShareInputSchema),
});

export const SetItemParticipantsInputSchema = z.object({
  itemId: z.string().min(1),
  shares: z.array(ItemShareInputSchema),
});

export const AdjustmentInputSchema = z.object({
  type: z.enum(["TAX", "TIP", "DISCOUNT"]),
  amountCents: z.number().int().nonnegative(),
  allocation: z.enum(["EVEN", "SUBTOTAL", "CUSTOM"]),
});

export const SetAdjustmentsInputSchema = z.object({
  billId: z.string().min(1),
  adjustments: z.array(AdjustmentInputSchema),
});

export const SetPayerInputSchema = z.object({
  billId: z.string().min(1),
  participantId: z.string().min(1),
});

export const BillIdSchema = z.object({ billId: z.string().min(1) });

export const ConfirmParticipantInputSchema = z.object({
  billId: z.string().min(1),
  participantId: z.string().min(1),
});

export const ReceiptUploadInputSchema = z.object({
  billId: z.string().min(1),
  contentType: z.string().trim().min(1),
});

export const SignUpInputSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
  name: z.string().trim().min(1).max(80).optional(),
});

export const SignInInputSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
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

// --- Bill item update ---

export const UpdateItemInputSchema = z.object({
  itemId: z.string().min(1),
  name: z.string().optional(),
  unitPriceCents: z.number().int().optional(),
  quantity: z.number().int().positive().optional(),
});

export const ApplyReceiptItemInputSchema = z.object({
  receiptItemId: z.string().min(1),
  shares: z.array(ItemShareInputSchema).min(1),
  quantityOverride: z.number().int().positive().optional(),
  unitPriceCentsOverride: z.number().int().positive().optional(),
});

// --- Friends ---

export const UpdateBillInputSchema = z.object({
  billId: z.string().min(1),
  title: z.string().trim().min(1).max(120).optional(),
  currency: z.string().trim().min(1).max(10).optional(),
  roundingStrategy: z.enum(["CENT", "NICKEL", "DOLLAR"]).optional(),
});

export const SendFriendRequestInputSchema = z.object({
  email: z.string().email(),
});

export const RespondFriendRequestInputSchema = z.object({
  friendshipId: z.string().min(1),
  accept: z.boolean(),
});
