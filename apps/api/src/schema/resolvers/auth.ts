import { z } from "zod";
import { GraphQLError } from "graphql";
import { Context } from "../../context.js";
import { hashPassword, normalizeEmail, signToken, verifyPassword } from "../../auth.js";
import { SignInInputSchema, SignUpInputSchema } from "../inputs.js";

type SignUpInput = z.infer<typeof SignUpInputSchema>;
type SignInInput = z.infer<typeof SignInInputSchema>;

/** In-memory rate limiter for auth endpoints */
const authAttempts = new Map<string, { count: number; resetAt: number }>();
const SIGN_IN_LIMIT = 5; // max attempts per window
const SIGN_UP_LIMIT = 3;
const WINDOW_MS = 60 * 1000; // 1 minute

function checkRateLimit(key: string, limit: number) {
  const now = Date.now();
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

export const authResolvers = {
  Query: {
    me: async (_parent: unknown, _args: unknown, ctx: Context) => {
      if (!ctx.user) return null;
      return ctx.prisma.user.findUnique({ where: { id: ctx.user.id } });
    },
  },
  Mutation: {
    signUp: async (_parent: unknown, { input }: { input: SignUpInput }, ctx: Context) => {
      const data = SignUpInputSchema.parse(input);
      const email = normalizeEmail(data.email);

      checkRateLimit(`signup:${email}`, SIGN_UP_LIMIT);

      const existing = await ctx.prisma.user.findUnique({ where: { email } });
      if (existing) {
        // Don't reveal that the email is already in use — prevents email enumeration
        throw new GraphQLError("Unable to create account. Please try a different email.", {
          extensions: { code: "VALIDATION_ERROR" },
        });
      }

      const passwordHash = await hashPassword(data.password);
      const user = await ctx.prisma.user.create({
        data: {
          email,
          name: data.name ?? null,
          passwordHash,
        },
      });

      const token = signToken({ id: user.id, email: user.email, name: user.name }, ctx.env.JWT_SECRET);
      return { token, user };
    },
    signIn: async (_parent: unknown, { input }: { input: SignInInput }, ctx: Context) => {
      const data = SignInInputSchema.parse(input);
      const email = normalizeEmail(data.email);

      checkRateLimit(`signin:${email}`, SIGN_IN_LIMIT);

      const user = await ctx.prisma.user.findUnique({ where: { email } });
      if (!user?.passwordHash) {
        throw new GraphQLError("Invalid credentials", {
          extensions: { code: "UNAUTHENTICATED" },
        });
      }

      const isValid = await verifyPassword(data.password, user.passwordHash);
      if (!isValid) {
        throw new GraphQLError("Invalid credentials", {
          extensions: { code: "UNAUTHENTICATED" },
        });
      }

      const token = signToken({ id: user.id, email: user.email, name: user.name }, ctx.env.JWT_SECRET);
      return { token, user };
    },
  },
};

