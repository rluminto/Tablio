# Tablio Operations

This runbook covers the hosted demo stack. The Render service serves the site and API on the same origin, with Neon PostgreSQL for persistent data.

## Release Checklist

```powershell
pnpm audit:prod
pnpm verify
pnpm db:check
pnpm test:db
pnpm test:e2e:live
```

Use `pnpm audit:prod` to fail the release on known production dependency advisories. `pnpm verify` includes that audit plus the no-database smoke gate: lint, typecheck, unit tests, production builds, smoke browser e2e, automated axe checks, keyboard/focus checks, responsive checks, and runtime console/page-error checks. Use `pnpm db:check` to confirm `DATABASE_URL` is reachable and all Prisma migrations are applied, then run `pnpm test:db` and `pnpm test:e2e:live` before production releases.

GitHub Actions runs the audit, unit and database tests, production build, receipt fixture checks, and full Chromium suite on the release branch and on pushes and pull requests targeting `main` or `develop`. It uses a disposable PostgreSQL service and mocked Gemini responses. A browser failure or flaky retry fails CI and attaches the Playwright report.

## Environment

API:

- `NODE_ENV=production`
- `DATABASE_URL`: managed Postgres connection string
- `JWT_SECRET`: random secret, at least 32 characters
- `APP_BASE_URL`: optional override for the origin Render supplies in `RENDER_EXTERNAL_URL`
- `ALLOWED_ORIGINS`: comma-separated extra origins for development or separate clients
- `LOG_LEVEL`: `info` by default; use `debug` only during short investigations
- `EMAIL_DELIVERY=disabled` in the public demo. For account emails, use `EMAIL_DELIVERY=smtp` with a provider reachable from your host plus `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, and any required credentials.
- Optional `ERROR_WEBHOOK_URL` and `ERROR_WEBHOOK_TOKEN` to forward structured `client_error` / `server_error` events to an external monitoring sink

Web:

- `VITE_API_URL=/graphql` for the same-origin deployment.

Use `/health` for process liveness and `/ready` to check database connectivity.

## Security Headers

The Render API applies defensive headers on every response: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and `Cache-Control: no-store`. Production API responses also include HSTS.

The same Node service applies security headers to the web app and serves hashed Vite assets with immutable cache headers.

## Logs

Every API request emits a structured `request completed` log with:

- `requestId`
- `method`
- `path`
- `statusCode`
- `durationMs`

The API also returns the same value in the `x-request-id` response header. Pass an `x-request-id` header from a client or support tool to correlate a user report with Render logs.

Unexpected GraphQL errors are logged by the server error handler. User-facing auth, validation, not-found, and authorization errors are not logged as server faults.

The web app reports React render crashes plus global `error` and `unhandledrejection` events through the `reportClientError` GraphQL mutation. These are emitted as structured API logs with `event=client_error`, the authenticated user id/email when present, URL, browser user agent, stack, and React component stack. When `ERROR_WEBHOOK_URL` is set, client and unexpected server errors are also forwarded as JSON with a 2.5 second timeout; webhook failures are logged as warnings and never block the user request.

## Database

Apply migrations before serving a new API version:

```powershell
pnpm --dir apps/api exec prisma migrate deploy --schema prisma/schema.prisma
```

For Neon, keep point-in-time restore enabled on the production branch. Before destructive migrations or manual data fixes, create a branch or snapshot from production and verify the rollback path.

Recommended backup drill:

1. Create a branch from production.
2. Run migrations against the branch.
3. Execute `pnpm db:check` and `pnpm test:db` with the branch connection string.
4. Confirm the app can sign in, create a bill, publish it, and view settlements.

## Incident Notes

- If auth fails only in production, verify `JWT_SECRET` is stable across deploys and not regenerated on every restart.
- If the web app cannot reach the API, check that the build points at `/graphql` and `/ready` returns HTTP 200.
- If a user reports a blank or recovered screen, search API logs for `event=client_error` around the report time and correlate with `userId`, URL, or `x-request-id` when available.
- If settlement data looks stale, run `computeSettlement` for the bill from the app summary page or GraphQL endpoint after confirming the bill data is correct.
