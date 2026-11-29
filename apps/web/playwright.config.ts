import { defineConfig, devices } from "@playwright/test";

const reuseExistingServer = process.env.PLAYWRIGHT_REUSE_SERVER === "true";
const apiPort = Number(process.env.PLAYWRIGHT_API_PORT ?? 4000);
const webPort = Number(process.env.PLAYWRIGHT_WEB_PORT ?? 5173);
const apiOrigin = `http://localhost:${apiPort}`;
const webOrigin = `http://localhost:${webPort}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: webOrigin,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "pnpm dev:api",
      url: `${apiOrigin}/health`,
      reuseExistingServer,
      cwd: "../../",
      env: {
        ...(process.env.RUN_LIVE_E2E === "true" ? {} : {
          DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://localhost:5432/tablio_unused",
        }),
        PORT: String(apiPort),
        APP_BASE_URL: webOrigin,
        ALLOWED_ORIGINS: webOrigin,
      },
      timeout: 120 * 1000,
    },
    {
      command: `pnpm --dir apps/web dev --port ${webPort} --strictPort`,
      url: webOrigin,
      reuseExistingServer,
      cwd: "../../",
      env: { VITE_API_URL: `${apiOrigin}/graphql`, VITE_ENABLE_GRAPHQL_WS: "false" },
      timeout: 120 * 1000,
    },
  ],
});
