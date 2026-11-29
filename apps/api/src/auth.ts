import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const SALT_ROUNDS = 12;

export type AuthUser = {
  id: string;
  email: string;
  name?: string | null;
  isDemo?: boolean;
  sessionVersion?: number;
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
  return jwt.sign({ sub: user.id, email: user.email, name: user.name ?? null, isDemo: user.isDemo, sessionVersion: user.sessionVersion }, secret, {
    algorithm: "HS256",
    expiresIn: expiresAt ? Math.floor(expiresAt.getTime() / 1_000) - Math.floor(Date.now() / 1_000) : "7d",
  });
}

export function verifyToken(token: string, secret: string): AuthUser | null {
  try {
    const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
    if (typeof payload === "string" || typeof payload.sub !== "string" || !payload.sub
      || typeof payload.email !== "string" || !payload.email || typeof payload.exp !== "number"
      || (payload.sessionVersion !== undefined && (!Number.isSafeInteger(payload.sessionVersion) || payload.sessionVersion < 0))) return null;
    return {
      id: payload.sub, email: payload.email, name: typeof payload.name === "string" ? payload.name : null,
      ...(payload.isDemo === true ? { isDemo: true } : {}),
      ...(payload.sessionVersion !== undefined ? { sessionVersion: payload.sessionVersion } : {}),
    };
  } catch {
    return null;
  }
}
