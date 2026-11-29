const { spawnSync } = require("node:child_process");
const { loadApiEnv } = require("./env-utils");

loadApiEnv();

const dbCheck = spawnSync("node", ["scripts/check-db.js"], {
  env: process.env,
  stdio: "inherit",
  shell: process.platform === "win32",
});

if (dbCheck.status !== 0) {
  process.exit(dbCheck.status ?? 1);
}

if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET is required for the live E2E flow.");
  process.exit(1);
}

const result = spawnSync(
  "pnpm",
  ["--dir", "apps/web", "test:e2e", "e2e/comprehensive-flow.spec.ts", "--project=chromium"],
  {
    env: {
      ...process.env,
      RUN_LIVE_E2E: "true",
    },
    stdio: "inherit",
    shell: process.platform === "win32",
  },
);

process.exit(result.status ?? 1);
