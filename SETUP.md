# Tablio Setup

This guide runs the cleaned demo app locally: React/Vite web, GraphQL API, and PostgreSQL.

## 1. Install Prerequisites

- Node.js 22.15 or newer in the Node 22 line
- pnpm 9.12.1
- A PostgreSQL database, either local Postgres or a Neon development branch

On Windows PowerShell, enable pnpm through Corepack:

```powershell
corepack enable
corepack prepare pnpm@9.12.1 --activate
pnpm --version
```

## 2. Install Dependencies

```powershell
pnpm install
```

The install step also runs Prisma client generation through `scripts/prepare.js`.

## 3. Create Environment Files

```powershell
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env.local
```

Edit `apps/api/.env`:

```env
DATABASE_URL=postgresql://user:password@host:5432/tablio?sslmode=require
JWT_SECRET=dev-secret-change-me
APP_BASE_URL=http://localhost:5173
ALLOWED_ORIGINS=http://localhost:5173
EMAIL_DELIVERY=log
```

With `EMAIL_DELIVERY=log`, signup verification and password reset links are printed in the API console. To enable account emails in production, configure SMTP using the [deployment checklist](DEPLOYMENT.md).

Edit `apps/web/.env.local` if your API is not using the default local URL:

```env
VITE_API_URL=http://localhost:4000/graphql
```

## 4. Prepare the Database

```powershell
pnpm db:generate
pnpm --filter @tablio/api db:migrate:deploy
```

Optional Prisma Studio:

```powershell
pnpm db:studio
```

## 5. Start the App

```powershell
pnpm dev
```

Open:

- Web app: http://localhost:5173
- GraphQL API: http://localhost:4000/graphql

## 6. Manual Smoke Test

1. Sign up with a test email and password.
2. Create a group.
3. Add group members.
4. Create a bill.
5. Add participants and items.
6. Assign item shares.
7. Add tax or tip if needed.
8. Publish the bill and review settlements.
9. Confirm a participant payment on the summary page.

## 7. Verification

```powershell
pnpm verify
```

Or run the pieces separately:

```powershell
pnpm audit:prod
pnpm lint
pnpm typecheck
pnpm --filter @tablio/shared test
pnpm --filter @tablio/web test -- --run
pnpm build
pnpm test:e2e:smoke
pnpm test:a11y
pnpm test:keyboard
pnpm test:responsive
pnpm test:runtime
```

API integration tests require a reachable PostgreSQL database in `DATABASE_URL`:

```powershell
pnpm db:check
pnpm test:db
```

The full live E2E flow needs the database migrated and the app able to start:

```powershell
pnpm --dir apps/web exec playwright install chromium
pnpm db:check
pnpm test:e2e:live
pnpm verify:full
```

## 8. Clean Generated Files

```powershell
pnpm clean
```

To also remove installed dependencies:

```powershell
pnpm clean:deps
pnpm install
```

## Troubleshooting

- If the API cannot connect to Postgres, verify `DATABASE_URL` and SSL settings.
- If CORS blocks the web app, ensure `ALLOWED_ORIGINS` includes `http://localhost:5173`.
- If Playwright says the browser is missing, rerun `pnpm --dir apps/web exec playwright install chromium`.
- If Prisma generation fails on Windows because files are locked, stop `pnpm dev`, then rerun `pnpm db:generate`.

For hosted release and backup notes, see [OPERATIONS.md](OPERATIONS.md).
