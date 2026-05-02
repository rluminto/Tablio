import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var __tablio_prisma: PrismaClient | undefined;
}

export const prisma: PrismaClient = globalThis.__tablio_prisma || new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalThis.__tablio_prisma = prisma;
}
