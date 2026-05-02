import { describe, it, expect } from "vitest";
import {
  CreateBillInputSchema,
  AddItemInputSchema,
  SignUpInputSchema,
  SignInInputSchema,
  SetAdjustmentsInputSchema,
  SetPayerInputSchema,
  JoinBillInputSchema,
  UpdateItemInputSchema,
  SendFriendRequestInputSchema,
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
      const { quantity, ...noQty } = valid;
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
  });

  // ── SendFriendRequestInput ───────────────────────────

  describe("SendFriendRequestInputSchema", () => {
    it("rejects invalid email", () => {
      expect(SendFriendRequestInputSchema.safeParse({ email: "nope" }).success).toBe(false);
    });
  });
});
