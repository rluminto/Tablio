import { z } from "zod";
import { timingSafeEqual } from "node:crypto";
import { GraphQLError } from "graphql";
import { Context } from "../../context.js";
import {
  createAccountToken,
  hashAccountToken,
  hashPassword,
  normalizeEmail,
  signToken,
  verifyPassword,
} from "../../auth.js";
import { logger } from "../../logger.js";
import { sendAccountEmail } from "../../mail.js";
import { requireUser } from "../guards.js";
import {
  RequestPasswordResetInputSchema,
  ResetPasswordInputSchema,
  SignInInputSchema,
  SignUpInputSchema,
  VerifyEmailInputSchema,
} from "../inputs.js";

type SignUpInput = z.infer<typeof SignUpInputSchema>;
type SignInInput = z.infer<typeof SignInInputSchema>;
type RequestPasswordResetInput = z.infer<typeof RequestPasswordResetInputSchema>;
type ResetPasswordInput = z.infer<typeof ResetPasswordInputSchema>;
type VerifyEmailInput = z.infer<typeof VerifyEmailInputSchema>;

function requireAccountEmail(ctx: Context) {
  if (ctx.env.EMAIL_DELIVERY === "disabled") {
    throw new GraphQLError("New accounts and password recovery are unavailable on this demo", {
      extensions: { code: "FORBIDDEN" },
    });
  }
}

function stagingAllowsEmail(ctx: Context, email: string) {
  return !ctx.env.STAGING_MODE || ctx.env.stagingAllowedEmails.includes(email);
}

function stageCodeMatches(code: string | null | undefined, expected: string | undefined) {
  return Boolean(code && expected && timingSafeEqual(
    Buffer.from(hashAccountToken(code), "hex"),
    Buffer.from(hashAccountToken(expected), "hex"),
  ));
}

/** In-memory rate limiter for auth endpoints */
const authAttempts = new Map<string, { count: number; resetAt: number }>();
const SIGN_IN_LIMIT = 5; // max attempts per window
const SIGN_UP_LIMIT = 3;
const PASSWORD_RESET_LIMIT = 3;
const EMAIL_VERIFICATION_LIMIT = 3;
const WINDOW_MS = 60 * 1000; // 1 minute
const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

function purgeExpiredAttempts(now: number) {
  for (const [key, entry] of authAttempts) {
    if (now > entry.resetAt) {
      authAttempts.delete(key);
    }
  }
}

function checkRateLimit(key: string, limit: number) {
  const now = Date.now();
  if (authAttempts.size > 500) purgeExpiredAttempts(now);
  const entry = authAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  if (entry.count >= limit) {
    throw new GraphQLError("Too many attempts. Please try again later.", {
      extensions: { code: "RATE_LIMITED" },
    });
  }
  entry.count++;
}

function accountActionUrl(ctx: Context, path: string, token: string) {
  const url = new URL(ctx.env.APP_BASE_URL);
  url.pathname = path;
  url.search = "";
  url.hash = "";
  url.searchParams.set("token", token);
  return url.toString();
}

async function sendAccountLink(
  ctx: Context,
  user: { id: string; email: string; name?: string | null },
  purpose: "verify-email" | "reset-password",
  token: string,
) {
  const path = purpose === "verify-email" ? "/auth/verify-email" : "/auth/reset-password";
  try {
    await sendAccountEmail(ctx.env, {
      to: user.email,
      name: user.name,
      purpose,
      link: accountActionUrl(ctx, path, token),
    });
    return true;
  } catch (error) {
    logger.error(
      {
        event: "account_email_failed",
        purpose,
        userId: user.id,
        stack: error instanceof Error ? error.stack : undefined,
      },
      error instanceof Error ? error.message : "Failed to send account email",
    );
    return false;
  }
}

async function issueEmailVerification(ctx: Context, user: { id: string; email: string; name?: string | null }) {
  const token = createAccountToken();
  await ctx.prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerificationTokenHash: hashAccountToken(token),
      emailVerificationExpiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
    },
  });
  return sendAccountLink(ctx, user, "verify-email", token);
}

export const authResolvers = {
  Query: {
    me: async (_parent: unknown, _args: unknown, ctx: Context) => {
      const session = ctx.session ?? ctx.user;
      if (!session) return null;
      return ctx.prisma.user.findUnique({ where: { id: session.id } });
    },
  },
  Mutation: {
    signUp: async (_parent: unknown, { input }: { input: SignUpInput }, ctx: Context) => {
      requireAccountEmail(ctx);
      const data = SignUpInputSchema.parse(input);
      const email = normalizeEmail(data.email);
      if (email.endsWith("@tablio.local")) {
        throw new GraphQLError("Enter an email address you can access", { extensions: { code: "VALIDATION_ERROR" } });
      }

      checkRateLimit(`signup:${email}`, SIGN_UP_LIMIT);
      if (ctx.env.STAGING_MODE && (!stagingAllowsEmail(ctx, email) || !stageCodeMatches(data.stagingCode, ctx.env.STAGING_ACCESS_CODE))) {
        throw new GraphQLError("Use an approved testing email and staging access code.", { extensions: { code: "FORBIDDEN" } });
      }

      const existing = await ctx.prisma.user.findUnique({ where: { email } });
      if (existing) {
        // Don't reveal that the email is already in use — prevents email enumeration
        throw new GraphQLError("Unable to create account. Please try a different email.", {
          extensions: { code: "VALIDATION_ERROR" },
        });
      }

      const passwordHash = await hashPassword(data.password);
      const emailVerificationToken = createAccountToken();
      const user = await ctx.prisma.user.create({
        data: {
          email,
          name: data.name ?? null,
          passwordHash,
          emailVerificationTokenHash: hashAccountToken(emailVerificationToken),
          emailVerificationExpiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
        },
      });

      await sendAccountLink(ctx, user, "verify-email", emailVerificationToken);

      const token = signToken(user, ctx.env.JWT_SECRET);
      return { token, user };
    },
    signIn: async (_parent: unknown, { input }: { input: SignInInput }, ctx: Context) => {
      const data = SignInInputSchema.parse(input);
      const email = normalizeEmail(data.email);

      checkRateLimit(`signin:${email}`, SIGN_IN_LIMIT);

      const user = await ctx.prisma.user.findUnique({ where: { email } });
      if (!user?.passwordHash || !stagingAllowsEmail(ctx, email)) {
        throw new GraphQLError("Invalid credentials", {
          extensions: { code: "BAD_USER_INPUT" },
        });
      }

      const isValid = await verifyPassword(data.password, user.passwordHash);
      if (!isValid) {
        throw new GraphQLError("Invalid credentials", {
          extensions: { code: "BAD_USER_INPUT" },
        });
      }

      const token = signToken(user, ctx.env.JWT_SECRET);
      return { token, user };
    },
    requestEmailVerification: async (_parent: unknown, _args: unknown, ctx: Context): Promise<boolean> => {
      requireAccountEmail(ctx);
      const sessionUser = requireUser({ user: ctx.session ?? ctx.user });
      checkRateLimit(`verify:${sessionUser.id}`, EMAIL_VERIFICATION_LIMIT);

      const user = await ctx.prisma.user.findUnique({ where: { id: sessionUser.id } });
      if (!user || user.emailVerified) return true;

      if (!await issueEmailVerification(ctx, user)) {
        throw new GraphQLError("Email delivery is temporarily unavailable. Try sending the link again.", {
          extensions: { code: "EMAIL_UNAVAILABLE" },
        });
      }
      return true;
    },
    verifyEmail: async (_parent: unknown, { input }: { input: VerifyEmailInput }, ctx: Context): Promise<boolean> => {
      const data = VerifyEmailInputSchema.parse(input);
      const { count } = await ctx.prisma.user.updateMany({
        where: {
          emailVerificationTokenHash: hashAccountToken(data.token),
          emailVerificationExpiresAt: { gt: new Date() },
        },
        data: {
          emailVerified: true,
          emailVerificationTokenHash: null,
          emailVerificationExpiresAt: null,
        },
      });
      if (count !== 1) {
        throw new GraphQLError("Verification link is invalid or expired.", {
          extensions: { code: "VALIDATION_ERROR" },
        });
      }

      return true;
    },
    requestPasswordReset: async (
      _parent: unknown,
      { input }: { input: RequestPasswordResetInput },
      ctx: Context,
    ): Promise<boolean> => {
      requireAccountEmail(ctx);
      const data = RequestPasswordResetInputSchema.parse(input);
      const email = normalizeEmail(data.email);

      checkRateLimit(`password-reset:${email}`, PASSWORD_RESET_LIMIT);
      if (!stagingAllowsEmail(ctx, email)) return true;

      const user = await ctx.prisma.user.findUnique({ where: { email } });
      if (!user?.passwordHash) return true;

      const token = createAccountToken();
      await ctx.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordResetTokenHash: hashAccountToken(token),
          passwordResetExpiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
        },
      });

      await sendAccountLink(ctx, user, "reset-password", token);
      return true;
    },
    resetPassword: async (
      _parent: unknown,
      { input }: { input: ResetPasswordInput },
      ctx: Context,
    ): Promise<boolean> => {
      const data = ResetPasswordInputSchema.parse(input);
      const user = await ctx.prisma.user.findFirst({
        where: {
          passwordResetTokenHash: hashAccountToken(data.token),
          passwordResetExpiresAt: { gt: new Date() },
        },
      });

      if (!user) {
        throw new GraphQLError("Password reset link is invalid or expired.", {
          extensions: { code: "VALIDATION_ERROR" },
        });
      }

      const passwordHash = await hashPassword(data.password);
      const { count } = await ctx.prisma.user.updateMany({
        where: {
          id: user.id,
          passwordResetTokenHash: hashAccountToken(data.token),
          passwordResetExpiresAt: { gt: new Date() },
        },
        data: {
          passwordHash,
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
          sessionVersion: { increment: 1 },
        },
      });
      if (count !== 1) {
        throw new GraphQLError("Password reset link is invalid or expired.", {
          extensions: { code: "VALIDATION_ERROR" },
        });
      }

      return true;
    },
  },
};

