import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const SALT_ROUNDS = 12;

export type AuthUser = {
  id: string;
  email: string;
  name?: string | null;
  isDemo?: boolean;
};

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export function createAccountToken() {
  return randomBytes(32).toString("base64url");
}

export function hashAccountToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function signToken(user: AuthUser, secret: string, expiresAt?: Date) {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name ?? null, isDemo: user.isDemo }, secret, {
    expiresIn: expiresAt ? Math.floor(expiresAt.getTime() / 1_000) - Math.floor(Date.now() / 1_000) : "7d",
  });
}

export function verifyToken(token: string, secret: string): AuthUser | null {
  try {
    const payload = jwt.verify(token, secret) as { sub?: string; email?: string; name?: string | null; isDemo?: boolean };
    if (!payload?.sub || !payload.email) return null;
    return { id: payload.sub, email: payload.email, name: payload.name ?? null, ...(payload.isDemo ? { isDemo: true } : {}) };
  } catch {
    return null;
  }
}
