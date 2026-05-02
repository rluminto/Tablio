# Tablio

Tablio is a bill splitter for friends and groups. The MVP supports account login, friend and group management, bill creation, item assignment, adjustments, settlements, and receipt OCR through a background worker.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Web | React 18, Vite, TypeScript, Apollo Client |
| API | GraphQL Yoga, Prisma, PostgreSQL |
| Worker | SQS polling, S3 receipt storage, Tesseract OCR |
| Shared | TypeScript split math, rounding, adjustments, settlement logic |
| Local infra | Docker Compose, Postgres, LocalStack |

## Quick Start

For the full setup, environment files, verification commands, and troubleshooting notes, follow [SETUP.md](SETUP.md).

```powershell
pnpm install
pnpm docker:dev
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/worker/.env.example apps/worker/.env
Copy-Item apps/web/.env.example apps/web/.env.local
pnpm db:generate
pnpm --filter @tablio/api db:migrate:deploy
pnpm dev
```

Open http://localhost:5173.

## Useful Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Starts web, API, and worker in watch mode |
| `pnpm docker:dev` | Starts local Postgres and LocalStack |
| `pnpm docker:dev:down` | Stops local Postgres and LocalStack |
| `pnpm typecheck` | Type-checks every workspace package |
| `pnpm test` | Runs all unit and integration tests |
| `pnpm test:e2e` | Runs the Playwright browser flow |
| `pnpm build` | Builds shared, API, web, and worker packages |
| `pnpm verify` | Runs typecheck, tests, build, and E2E |
| `pnpm clean` | Removes generated build/test/log artifacts |
| `pnpm clean:deps` | Also removes workspace `node_modules` folders |

## Project Structure

```text
apps/
  api/      GraphQL server, Prisma schema, migrations, API tests
  web/      React app, route pages, UI components, Playwright tests
  worker/   Receipt OCR background processor
packages/
  shared/   Split math, rounding, adjustment, and settlement utilities
infra/
  localstack/   Local S3/SQS bootstrap script
  docker/       Production Dockerfiles and nginx config
scripts/
  prepare.js    Prisma client generation helper
  clean.js      Cross-platform cleanup helper
```

## Docs

- [SETUP.md](SETUP.md): local setup, verification, and troubleshooting
- [SPECS.md](SPECS.md): technical specification
- [PRODUCT_OVERVIEW.md](PRODUCT_OVERVIEW.md): product overview
