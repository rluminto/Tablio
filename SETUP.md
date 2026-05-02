# Tablio Setup

This guide gets the MVP running locally with the web app, GraphQL API, worker, Postgres, and LocalStack S3/SQS.

## 1. Install Prerequisites

Install these first:

- Node.js 20 or newer
- pnpm 9.12.1
- Docker Desktop

On Windows PowerShell, enable pnpm through Corepack:

```powershell
corepack enable
corepack prepare pnpm@9.12.1 --activate
pnpm --version
```

## 2. Install Dependencies

From the project root:

```powershell
pnpm install
```

The install step also runs Prisma client generation through `scripts/prepare.js`.

## 3. Start Local Infrastructure

Start Postgres and LocalStack:

```powershell
pnpm docker:dev
```

This starts:

| Service | URL |
| --- | --- |
| Postgres | `localhost:5435` |
| LocalStack S3/SQS | `http://localhost:4566` |

LocalStack automatically creates the `tablio-receipts` S3 bucket and the `receipt-processing` SQS queue.

## 4. Create Environment Files

Copy the examples:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/worker/.env.example apps/worker/.env
Copy-Item apps/web/.env.example apps/web/.env.local
```

For local development, the example values are already wired to Docker Compose. For production, replace `JWT_SECRET`, database, S3, SQS, and origin values with real private values.

## 5. Prepare the Database

Generate Prisma and apply migrations:

```powershell
pnpm db:generate
pnpm --filter @tablio/api db:migrate:deploy
```

Optional: open Prisma Studio:

```powershell
pnpm db:studio
```

## 6. Install Playwright Browser

Do this once before running E2E tests:

```powershell
pnpm --dir apps/web exec playwright install chromium
```

## 7. Start the App

Start all development services:

```powershell
pnpm dev
```

Then open:

- Web app: http://localhost:5173
- GraphQL API: http://localhost:4000/graphql

Recommended manual smoke test:

1. Open the web app.
2. Sign up with a test email and password.
3. Create a bill.
4. Add friends or participants.
5. Add a few bill items.
6. Assign shares.
7. Add tax or tip if needed.
8. Open the summary and confirm settlements appear.

## 8. Verify Everything

Run the full automated check:

```powershell
pnpm verify
```

Or run the pieces separately:

```powershell
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

E2E tests need Docker services running because they create real users and bills through the API.

## 9. Clean Generated Files

Remove build outputs, test reports, and logs:

```powershell
pnpm clean
```

To also remove installed dependencies:

```powershell
pnpm clean:deps
```

After `clean:deps`, run `pnpm install` again.

## 10. Stop or Reset Local Services

Stop Docker services while keeping the local database volume:

```powershell
pnpm docker:dev:down
```

Fully reset local database and LocalStack data:

```powershell
docker compose -f docker-compose.dev.yml down -v
```

That second command deletes local app data.

## Troubleshooting

If the API cannot connect to Postgres, confirm Docker Desktop is running and `tablio-postgres-dev` is healthy:

```powershell
docker ps
```

If receipt upload or OCR fails, restart LocalStack so the bucket and queue are recreated:

```powershell
docker compose -f docker-compose.dev.yml restart localstack
```

If Playwright says the browser is missing, rerun:

```powershell
pnpm --dir apps/web exec playwright install chromium
```

If Prisma generation fails on Windows because files are locked, stop `pnpm dev`, then rerun:

```powershell
pnpm db:generate
```
