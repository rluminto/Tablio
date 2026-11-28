# Tablio

Tablio splits itemized bills for friends and groups. Create a group or join by invite code, assign shares, add tax, tips, or discounts, and see who pays whom. Use **Try demo account** on the sign-in page to explore an editable workspace with sample bills.

## Demo Stack

| Layer | Technology |
| --- | --- |
| Web | React 18, Vite, TypeScript, Apollo Client |
| API | GraphQL Yoga, Prisma, PostgreSQL |
| Shared | TypeScript split math, rounding, adjustments, settlement logic |
| Deployment | Render web and API, Neon Postgres |

## Quick Start

For full local setup, see [SETUP.md](SETUP.md). For the student demo deployment, see [DEMO_DEPLOYMENT.md](DEMO_DEPLOYMENT.md).

```powershell
pnpm install
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env.local
pnpm db:generate
pnpm --filter @tablio/api db:migrate:deploy
pnpm dev
```

Open http://localhost:5173.

## Useful Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Starts the API and web app in watch mode |
| `pnpm dev:api` | Starts only the GraphQL API |
| `pnpm dev:web` | Starts only the Vite web app |
| `pnpm db:seed` | Creates or reuses the local demo fixtures |
| `pnpm eval:receipts` | Benchmarks the receipt extractor against 12 synthetic receipts |
| `pnpm typecheck` | Type-checks all workspace packages |
| `pnpm test` | Runs unit tests; database integration suites are skipped by default |
| `pnpm test:db` | Runs API integration tests against `DATABASE_URL` |
| `pnpm test:e2e` | Runs Playwright specs; live API/DB flow is skipped unless enabled |
| `pnpm test:e2e:smoke` | Runs the landing/auth Playwright smoke test |
| `pnpm test:e2e:live` | Runs the live API/database Playwright flow |
| `pnpm test:a11y` | Runs automated axe checks for public web routes |
| `pnpm test:keyboard` | Runs Playwright keyboard/focus accessibility checks |
| `pnpm test:responsive` | Checks key routes for mobile/desktop overflow |
| `pnpm test:runtime` | Checks key routes for browser page/console errors |
| `pnpm build` | Builds shared, API, and web packages |
| `pnpm audit:prod` | Checks production dependencies for known security advisories |
| `pnpm db:check` | Verifies `DATABASE_URL` is reachable and migrations are applied |
| `pnpm verify` | Runs production dependency audit, lint, typecheck, unit tests, build, smoke e2e, axe, keyboard, responsive, and runtime checks |
| `pnpm verify:full` | Runs production dependency audit, DB integration, and the live e2e flow |
| `pnpm clean` | Removes generated build/test/log artifacts |

## Project Structure

```text
apps/
  api/      GraphQL server, Prisma schema, migrations, API tests
  web/      React app, route pages, UI components, Playwright tests
packages/
  shared/   Split math, rounding, adjustment, and settlement utilities
scripts/
  prepare.js    Prisma client generation helper
  clean.js      Cross-platform cleanup helper
```

## Docs

- [SETUP.md](SETUP.md): local setup, verification, and troubleshooting
- [DEMO_DEPLOYMENT.md](DEMO_DEPLOYMENT.md): single-service Render deployment with Neon
- [OPERATIONS.md](OPERATIONS.md): release checks, logs, migrations, and backup notes
- [SPECS.md](SPECS.md): technical specification
- [PRODUCT_OVERVIEW.md](PRODUCT_OVERVIEW.md): product overview
