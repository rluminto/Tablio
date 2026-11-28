import { env } from "./env.js";
import { prisma } from "./prisma.js";
import { verifyToken, type AuthUser } from "./auth.js";
import { createLoaders, type Loaders } from "./loaders.js";

export interface Context {
  env: typeof env;
  prisma: typeof prisma;
  user: AuthUser | null;
  loaders: Loaders;
}

export const createContext = ({ request }: { request: Request }): Context => {
  return createContextForAuthorization(request.headers.get("authorization") ?? "");
};

export function createContextForAuthorization(authHeader: string): Context {
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice("Bearer ".length).trim() : "";
  const user = token ? verifyToken(token, env.JWT_SECRET) : null;
  return { env, prisma, user, loaders: createLoaders(prisma) };
}
