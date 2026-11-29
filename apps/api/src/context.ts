import { env } from "./env.js";
import { prisma } from "./prisma.js";
import { verifyToken, type AuthUser } from "./auth.js";
import { createLoaders, type Loaders } from "./loaders.js";

export interface Context {
  env: typeof env;
  prisma: typeof prisma;
  user: AuthUser | null;
  session?: AuthUser | null;
  loaders: Loaders;
}

export const createContext = ({ request }: { request: Request }): Promise<Context> => {
  return createContextForAuthorization(request.headers.get("authorization") ?? "");
};

export async function createContextForAuthorization(authHeader: string): Promise<Context> {
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice("Bearer ".length).trim() : "";
  const claims = token ? verifyToken(token, env.JWT_SECRET) : null;
  const account = claims ? await prisma.user.findUnique({
    where: { id: claims.id },
    select: { id: true, email: true, name: true, emailVerified: true, demoExpiresAt: true, sessionVersion: true },
  }) : null;
  const demo = Boolean(account?.demoExpiresAt);
  const valid = claims && account && account.sessionVersion === (claims.sessionVersion ?? 0)
    && (demo ? env.DEMO_ENABLED && account.demoExpiresAt! > new Date() : !env.STAGING_MODE || env.stagingAllowedEmails.includes(account.email));
  const session = valid ? { id: account.id, email: account.email, name: account.name, ...(demo && { isDemo: true }) } : null;
  const user = env.STAGING_MODE && !account?.emailVerified ? null : session;
  return { env, prisma, session, user, loaders: createLoaders(prisma) };
}
