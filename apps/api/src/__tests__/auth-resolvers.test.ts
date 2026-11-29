import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashAccountToken, verifyPassword } from "../auth.js";
import type { Context } from "../context.js";
import { sendAccountEmail } from "../mail.js";
import { authResolvers } from "../schema/resolvers/auth.js";

vi.mock("../mail.js", () => ({
  sendAccountEmail: vi.fn(),
}));

const baseUser = {
  id: "user-1",
  email: "newgrad@example.com",
  name: "New Grad",
  passwordHash: "existing-hash",
  emailVerified: false,
};

function createContext(user: Context["user"] = null, prismaUser = {}) {
  return {
    env: {
      APP_BASE_URL: "https://tablio.example",
      JWT_SECRET: "test-secret-key-that-is-long-enough",
      EMAIL_DELIVERY: "log",
    },
    user,
    prisma: {
      user: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        ...prismaUser,
      },
    },
    loaders: {},
  } as unknown as Context;
}

describe("auth resolvers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("stores a hashed verification token and sends a verification link during sign up", async () => {
    const ctx = createContext(null, {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockImplementation(async ({ data }) => ({ ...baseUser, ...data })),
    });

    const result = await authResolvers.Mutation.signUp(
      null,
      { input: { email: "  NewGrad@Example.COM  ", password: "Password123!", name: "New Grad" } },
      ctx,
    );

    expect(result.token).toBeTruthy();
    expect(ctx.prisma.user.findUnique).toHaveBeenCalledWith({ where: { email: "newgrad@example.com" } });

    const createData = vi.mocked(ctx.prisma.user.create).mock.calls[0]?.[0].data;
    expect(createData.email).toBe("newgrad@example.com");
    expect(createData.emailVerificationTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(createData.emailVerificationExpiresAt).toBeInstanceOf(Date);

    const sent = vi.mocked(sendAccountEmail).mock.calls[0]?.[1];
    expect(sent.purpose).toBe("verify-email");
    expect(sent.to).toBe("newgrad@example.com");
    expect(sent.link).toContain("https://tablio.example/auth/verify-email?token=");
    expect(sent.link).not.toContain(createData.emailVerificationTokenHash);
  });

  it("requests a password reset without exposing whether an email exists", async () => {
    const knownUserCtx = createContext(null, {
      findUnique: vi.fn().mockResolvedValue(baseUser),
      update: vi.fn().mockResolvedValue(baseUser),
    });

    await expect(
      authResolvers.Mutation.requestPasswordReset(
        null,
        { input: { email: "  NewGrad@Example.COM  " } },
        knownUserCtx,
      ),
    ).resolves.toBe(true);

    expect(knownUserCtx.prisma.user.findUnique).toHaveBeenCalledWith({ where: { email: "newgrad@example.com" } });
    const updateData = vi.mocked(knownUserCtx.prisma.user.update).mock.calls[0]?.[0].data;
    expect(updateData.passwordResetTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(updateData.passwordResetExpiresAt).toBeInstanceOf(Date);

    const sent = vi.mocked(sendAccountEmail).mock.calls[0]?.[1];
    expect(sent.purpose).toBe("reset-password");
    expect(sent.link).toContain("https://tablio.example/auth/reset-password?token=");
    expect(sent.link).not.toContain(updateData.passwordResetTokenHash);

    vi.clearAllMocks();

    const unknownUserCtx = createContext(null, {
      findUnique: vi.fn().mockResolvedValue(null),
      update: vi.fn(),
    });

    await expect(
      authResolvers.Mutation.requestPasswordReset(
        null,
        { input: { email: "missing@example.com" } },
        unknownUserCtx,
      ),
    ).resolves.toBe(true);

    expect(unknownUserCtx.prisma.user.update).not.toHaveBeenCalled();
    expect(sendAccountEmail).not.toHaveBeenCalled();
  });

  it("verifies email tokens and clears one-time verification state", async () => {
    const token = "email-token-that-is-long-enough-for-tests";
    const ctx = createContext(null, {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    });

    await expect(authResolvers.Mutation.verifyEmail(null, { input: { token } }, ctx)).resolves.toBe(true);

    expect(ctx.prisma.user.updateMany).toHaveBeenCalledWith({
      where: {
        emailVerificationTokenHash: hashAccountToken(token),
        emailVerificationExpiresAt: { gt: expect.any(Date) },
      },
      data: {
        emailVerified: true,
        emailVerificationTokenHash: null,
        emailVerificationExpiresAt: null,
      },
    });
  });

  it("rejects invalid or expired email verification tokens", async () => {
    const ctx = createContext(null, {
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    });

    await expect(
      authResolvers.Mutation.verifyEmail(null, { input: { token: "expired-token-that-is-long-enough" } }, ctx),
    ).rejects.toMatchObject({
      message: "Verification link is invalid or expired.",
    });
  });

  it("updates passwords from valid reset tokens and clears the one-time token", async () => {
    const token = "password-token-that-is-long-enough-for-tests";
    const ctx = createContext(null, {
      findFirst: vi.fn().mockResolvedValue(baseUser),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    });

    await expect(
      authResolvers.Mutation.resetPassword(null, { input: { token, password: "BetterPass123!" } }, ctx),
    ).resolves.toBe(true);

    expect(ctx.prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        passwordResetTokenHash: hashAccountToken(token),
        passwordResetExpiresAt: { gt: expect.any(Date) },
      },
    });

    const updateArgs = vi.mocked(ctx.prisma.user.updateMany).mock.calls[0]?.[0];
    expect(updateArgs.where).toEqual({
      id: "user-1",
      passwordResetTokenHash: hashAccountToken(token),
      passwordResetExpiresAt: { gt: expect.any(Date) },
    });
    expect(updateArgs.data.sessionVersion).toEqual({ increment: 1 });
    expect(updateArgs.data.passwordResetTokenHash).toBeNull();
    expect(updateArgs.data.passwordResetExpiresAt).toBeNull();
    expect(updateArgs.data.passwordHash).not.toBe("BetterPass123!");
    const passwordHash = updateArgs.data.passwordHash;
    expect(typeof passwordHash).toBe("string");
    await expect(verifyPassword("BetterPass123!", passwordHash as string)).resolves.toBe(true);
  });
});
