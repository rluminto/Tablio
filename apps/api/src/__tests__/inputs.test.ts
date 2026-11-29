import { describe, it, expect } from "vitest";
import {
  CreateBillInputSchema,
  AddItemInputSchema,
  SignUpInputSchema,
  SignInInputSchema,
  SetAdjustmentsInputSchema,
  SetItemParticipantsInputSchema,
  JoinBillInputSchema,
  UpdateItemInputSchema,
  ClientErrorInputSchema,
  RequestPasswordResetInputSchema,
  ResetPasswordInputSchema,
  VerifyEmailInputSchema,
  SendFriendRequestInputSchema,
  QueryPaginationSchema,
  UpdateBillInputSchema,
} from "../schema/inputs.js";

describe("Zod input schemas", () => {
  // ── CreateBillInput ──────────────────────────────────

  describe("CreateBillInputSchema", () => {
    it("accepts valid input", () => {
      const result = CreateBillInputSchema.safeParse({ title: "Dinner", currency: "USD" });
      expect(result.success).toBe(true);
    });

    it("rejects empty title", () => {
      const result = CreateBillInputSchema.safeParse({ title: "", currency: "USD" });
      expect(result.success).toBe(false);
    });

    it("rejects empty currency", () => {
      const result = CreateBillInputSchema.safeParse({ title: "Dinner", currency: "" });
      expect(result.success).toBe(false);
    });

    it("trims whitespace from title", () => {
      const result = CreateBillInputSchema.parse({ title: "  Lunch  ", currency: "EUR" });
      expect(result.title).toBe("Lunch");
    });

    it("accepts optional roundingStrategy", () => {
      const result = CreateBillInputSchema.parse({ title: "X", currency: "USD", roundingStrategy: "NICKEL" });
      expect(result.roundingStrategy).toBe("NICKEL");
    });

    it("rejects invalid roundingStrategy", () => {
      const result = CreateBillInputSchema.safeParse({ title: "X", currency: "USD", roundingStrategy: "INVALID" });
      expect(result.success).toBe(false);
    });
  });

  // ── AddItemInput ─────────────────────────────────────

  describe("AddItemInputSchema", () => {
    const valid = {
      billId: "bill-1",
      name: "Pizza",
      unitPriceCents: 1500,
      quantity: 2,
      shares: [{ participantId: "p1", shareWeight: 1 }],
    };

    it("accepts valid input", () => {
      expect(AddItemInputSchema.safeParse(valid).success).toBe(true);
    });

    it("defaults quantity to 1", () => {
      const { quantity: _quantity, ...noQty } = valid;
      const result = AddItemInputSchema.parse(noQty);
      expect(result.quantity).toBe(1);
    });

    it("rejects zero unitPriceCents", () => {
      expect(AddItemInputSchema.safeParse({ ...valid, unitPriceCents: 0 }).success).toBe(false);
    });

    it("rejects negative unitPriceCents", () => {
      expect(AddItemInputSchema.safeParse({ ...valid, unitPriceCents: -100 }).success).toBe(false);
    });

    it("rejects non-integer unitPriceCents", () => {
      expect(AddItemInputSchema.safeParse({ ...valid, unitPriceCents: 15.5 }).success).toBe(false);
    });

    it("rejects name over 120 chars", () => {
      expect(AddItemInputSchema.safeParse({ ...valid, name: "A".repeat(121) }).success).toBe(false);
    });

    it("rejects zero shareWeight", () => {
      expect(
        AddItemInputSchema.safeParse({
          ...valid,
          shares: [{ participantId: "p1", shareWeight: 0 }],
        }).success,
      ).toBe(false);
    });

    it("accepts an optimistic bill timestamp", () => {
      const result = AddItemInputSchema.parse({
        ...valid,
        expectedBillUpdatedAt: "2026-08-25T12:00:00.000Z",
      });

      expect(result.expectedBillUpdatedAt?.toISOString()).toBe("2026-08-25T12:00:00.000Z");
    });
  });

  // ── SetAdjustmentsInput ──────────────────────────────

  describe("SetAdjustmentsInputSchema", () => {
    it("accepts valid adjustments", () => {
      const result = SetAdjustmentsInputSchema.safeParse({
        billId: "b1",
        adjustments: [{ type: "TAX", amountCents: 500, allocation: "EVEN" }],
      });
      expect(result.success).toBe(true);
    });

    it("rejects negative amountCents", () => {
      const result = SetAdjustmentsInputSchema.safeParse({
        billId: "b1",
        adjustments: [{ type: "TAX", amountCents: -1, allocation: "EVEN" }],
      });
      expect(result.success).toBe(false);
    });

    it("rejects invalid adjustment type", () => {
      const result = SetAdjustmentsInputSchema.safeParse({
        billId: "b1",
        adjustments: [{ type: "FEE", amountCents: 100, allocation: "EVEN" }],
      });
      expect(result.success).toBe(false);
    });

    it("accepts an optimistic bill timestamp", () => {
      const result = SetAdjustmentsInputSchema.parse({
        billId: "b1",
        adjustments: [{ type: "TAX", amountCents: 500, allocation: "EVEN" }],
        expectedBillUpdatedAt: "2026-08-25T12:00:00.000Z",
      });

      expect(result.expectedBillUpdatedAt?.toISOString()).toBe("2026-08-25T12:00:00.000Z");
    });
  });

  // ── SignUp / SignIn ──────────────────────────────────

  describe("SignUpInputSchema", () => {
    it("accepts valid signup", () => {
      const result = SignUpInputSchema.safeParse({ email: "a@b.com", password: "12345678" });
      expect(result.success).toBe(true);
    });

    it("rejects short password", () => {
      const result = SignUpInputSchema.safeParse({ email: "a@b.com", password: "1234567" });
      expect(result.success).toBe(false);
    });

    it("rejects invalid email", () => {
      expect(SignUpInputSchema.safeParse({ email: "not-email", password: "12345678" }).success).toBe(false);
    });

    it("trims email", () => {
      const result = SignUpInputSchema.parse({ email: "  x@y.com  ", password: "12345678" });
      expect(result.email).toBe("x@y.com");
    });
  });

  describe("SignInInputSchema", () => {
    it("rejects empty password", () => {
      expect(SignInInputSchema.safeParse({ email: "a@b.com", password: "" }).success).toBe(false);
    });
  });

  describe("Account recovery schemas", () => {
    it("normalizes password reset request emails", () => {
      const result = RequestPasswordResetInputSchema.parse({ email: "  Reset@Example.COM  " });
      expect(result.email).toBe("Reset@Example.COM");
    });

    it("requires strong-enough reset payloads", () => {
      expect(ResetPasswordInputSchema.safeParse({ token: "x".repeat(32), password: "12345678" }).success).toBe(true);
      expect(ResetPasswordInputSchema.safeParse({ token: "short", password: "12345678" }).success).toBe(false);
      expect(ResetPasswordInputSchema.safeParse({ token: "x".repeat(32), password: "short" }).success).toBe(false);
    });

    it("requires a verification token", () => {
      expect(VerifyEmailInputSchema.safeParse({ token: "x".repeat(32) }).success).toBe(true);
      expect(VerifyEmailInputSchema.safeParse({ token: "short" }).success).toBe(false);
    });
  });

  // -- Client telemetry ----------------------------------

  describe("ClientErrorInputSchema", () => {
    it("trims and bounds client error payloads", () => {
      const result = ClientErrorInputSchema.parse({
        message: `  ${"x".repeat(600)}  `,
        stack: "s".repeat(9_000),
        componentStack: "c".repeat(9_000),
        url: "u".repeat(3_000),
        userAgent: "a".repeat(700),
        source: "react-error-boundary",
      });

      expect(result.message).toHaveLength(500);
      expect(result.stack).toHaveLength(8_000);
      expect(result.componentStack).toHaveLength(8_000);
      expect(result.url).toHaveLength(2_000);
      expect(result.userAgent).toHaveLength(500);
      expect(result.source).toBe("react-error-boundary");
    });

    it("rejects empty client error messages", () => {
      expect(ClientErrorInputSchema.safeParse({ message: "   " }).success).toBe(false);
    });
  });

  // ── JoinBillInput ────────────────────────────────────

  describe("JoinBillInputSchema", () => {
    it("rejects displayName over 80 chars", () => {
      expect(JoinBillInputSchema.safeParse({ billId: "b1", displayName: "X".repeat(81) }).success).toBe(false);
    });
  });

  // ── UpdateItemInput ──────────────────────────────────

  describe("UpdateItemInputSchema", () => {
    it("rejects non-positive quantity", () => {
      expect(UpdateItemInputSchema.safeParse({ itemId: "i1", quantity: 0 }).success).toBe(false);
    });

    it("accepts an optimistic bill timestamp", () => {
      const result = UpdateItemInputSchema.parse({
        itemId: "i1",
        quantity: 2,
        expectedBillUpdatedAt: "2026-08-25T12:00:00.000Z",
      });

      expect(result.expectedBillUpdatedAt?.toISOString()).toBe("2026-08-25T12:00:00.000Z");
    });
  });

  // ── SetItemParticipantsInput ─────────────────────────

  describe("SetItemParticipantsInputSchema", () => {
    it("accepts an optimistic bill timestamp", () => {
      const result = SetItemParticipantsInputSchema.parse({
        itemId: "i1",
        shares: [{ participantId: "p1", shareWeight: 1 }],
        expectedBillUpdatedAt: "2026-08-25T12:00:00.000Z",
      });

      expect(result.expectedBillUpdatedAt?.toISOString()).toBe("2026-08-25T12:00:00.000Z");
    });
  });

  // ── UpdateBillInput ──────────────────────────────────

  describe("UpdateBillInputSchema", () => {
    it("accepts an optimistic concurrency timestamp", () => {
      const result = UpdateBillInputSchema.parse({
        billId: "b1",
        title: "Dinner",
        expectedUpdatedAt: "2026-08-25T12:00:00.000Z",
      });

      expect(result.expectedUpdatedAt).toBeInstanceOf(Date);
      expect(result.expectedUpdatedAt?.toISOString()).toBe("2026-08-25T12:00:00.000Z");
    });

    it("rejects invalid optimistic concurrency timestamps", () => {
      expect(
        UpdateBillInputSchema.safeParse({
          billId: "b1",
          title: "Dinner",
          expectedUpdatedAt: "not-a-date",
        }).success,
      ).toBe(false);
    });
  });

  // ── SendFriendRequestInput ───────────────────────────

  describe("SendFriendRequestInputSchema", () => {
    it("rejects invalid email", () => {
      expect(SendFriendRequestInputSchema.safeParse({ email: "nope" }).success).toBe(false);
    });

    it("trims email addresses", () => {
      const result = SendFriendRequestInputSchema.parse({ email: "  friend@example.com  " });
      expect(result.email).toBe("friend@example.com");
    });
  });

  // ── Query pagination ─────────────────────────────────

  describe("QueryPaginationSchema", () => {
    it("defaults to a first page of 24 records", () => {
      expect(QueryPaginationSchema.parse({})).toEqual({ limit: 24, offset: 0 });
    });

    it("rejects oversized pages", () => {
      expect(QueryPaginationSchema.safeParse({ limit: 101, offset: 0 }).success).toBe(false);
    });

    it("rejects negative offsets", () => {
      expect(QueryPaginationSchema.safeParse({ limit: 24, offset: -1 }).success).toBe(false);
    });
  });
});
