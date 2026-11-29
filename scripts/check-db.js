const { spawnSync } = require("node:child_process");
const { resolve } = require("node:path");
const { loadApiEnv } = require("./env-utils");

loadApiEnv();

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required for database verification.");
  process.exit(1);
}

const result = spawnSync(
  "pnpm",
  ["exec", "prisma", "migrate", "status", "--schema", "prisma/schema.prisma"],
  {
    cwd: resolve("apps/api"),
    env: process.env,
    stdio: "inherit",
    shell: process.platform === "win32",
  },
);

if (result.status !== 0) {
  console.error("Database verification failed. Confirm DATABASE_URL is reachable and Prisma migrations are applied.");
}

process.exit(result.status ?? 1);
