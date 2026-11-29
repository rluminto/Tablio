import { describe, it, expect } from "vitest";
import {
  createAccountToken,
  hashAccountToken,
  hashPassword,
  normalizeEmail,
  signToken,
  verifyPassword,
  verifyToken,
} from "../auth.js";

describe("auth", () => {
  describe("normalizeEmail", () => {
    it("lowercases and trims", () => {
      expect(normalizeEmail("  Alice@Example.COM  ")).toBe("alice@example.com");
    });
  });

  describe("hashPassword / verifyPassword", () => {
    it("hashes and verifies a password", async () => {
      const hash = await hashPassword("MyP@ssw0rd!");
      expect(hash).not.toBe("MyP@ssw0rd!");
      expect(hash).toMatch(/^\$2[aby]?\$/); // bcrypt prefix
      expect(await verifyPassword("MyP@ssw0rd!", hash)).toBe(true);
    });

    it("rejects wrong password", async () => {
      const hash = await hashPassword("correct");
      expect(await verifyPassword("wrong", hash)).toBe(false);
    });
  });

  describe("account action tokens", () => {
    it("creates URL-safe reset tokens and hashes them deterministically", () => {
      const token = createAccountToken();
      const hash = hashAccountToken(token);

      expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(token.length).toBeGreaterThanOrEqual(32);
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
      expect(hashAccountToken(token)).toBe(hash);
      expect(hashAccountToken(`${token}x`)).not.toBe(hash);
    });
  });

  describe("signToken / verifyToken", () => {
    const secret = "test-secret-key-that-is-long-enough";
    const user = { id: "user-1", email: "a@b.com", name: "Alice" };

    it("round-trips a user through sign and verify", () => {
      const token = signToken(user, secret);
      const result = verifyToken(token, secret);
      expect(result).toMatchObject({ id: "user-1", email: "a@b.com", name: "Alice" });
    });

    it("returns null for invalid token", () => {
      expect(verifyToken("garbage.token.here", secret)).toBeNull();
    });

    it("returns null for wrong secret", () => {
      const token = signToken(user, secret);
      expect(verifyToken(token, "wrong-secret")).toBeNull();
    });

    it("rejects expired demo sessions", () => {
      const token = signToken({ ...user, isDemo: true }, secret, new Date(Date.now() - 1000));
      expect(verifyToken(token, secret)).toBeNull();
    });

    it("handles user without name", () => {
      const noName = { id: "u2", email: "b@c.com", name: null };
      const token = signToken(noName, secret);
      const result = verifyToken(token, secret);
      expect(result).toMatchObject({ id: "u2", email: "b@c.com", name: null });
    });
  });
});
