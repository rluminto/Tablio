import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const SALT_ROUNDS = 12;

export type AuthUser = {
  id: string;
  email: string;
  name?: string | null;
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

export function signToken(user: AuthUser, secret: string) {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name ?? null }, secret, {
    expiresIn: "7d",
  });
}

export function verifyToken(token: string, secret: string): AuthUser | null {
  try {
    const payload = jwt.verify(token, secret) as { sub?: string; email?: string; name?: string | null };
    if (!payload?.sub || !payload.email) return null;
    return { id: payload.sub, email: payload.email, name: payload.name ?? null };
  } catch {
    return null;
  }
}
