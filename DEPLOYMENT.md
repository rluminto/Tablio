# Deploy Tablio on Render and Neon

One Render Node service serves the Vite app and GraphQL API on the same HTTPS origin. Neon provides PostgreSQL. This deploy uses Render’s native Node runtime and does not require a container build.

## 1. Verify the release locally

Use Node.js 22.15 or newer in the Node 22 line and pnpm 9.12.1. Run the database and browser checks against a local database or a Neon development branch.

```sh
pnpm install --frozen-lockfile
pnpm verify
pnpm --filter @tablio/api db:migrate:deploy
pnpm test:db
pnpm test:e2e:live
pnpm eval:receipts --check-fixtures
```

Use `EMAIL_DELIVERY=log` for local signup and recovery tests. A Gemini key is optional for these checks. The preloaded demo receipts work without one.

## Account-enabled staging

Use `render.staging.yaml` and branch `codex/tablio-staging` for the separate staging service. Provision a fresh Neon database. Store its pooled URL as `DATABASE_URL` and direct URL as `DIRECT_DATABASE_URL`, both with TLS. The staging Blueprint applies migrations through the direct URL after the build and checks `/ready` before serving traffic.

- Supply the approved tester email addresses in `STAGING_ALLOWED_EMAILS` as a comma-separated list. Share the Render-generated `STAGING_ACCESS_CODE` with those testers privately. Keep the signing secret stable across deploys. Staging disables demo entry and requires email verification before opening the workspace.
- Supply `RESEND_API_KEY` and `EMAIL_FROM` in the staging service. For the first inbox smoke test, Resend's test sender can send to the Resend account email. Use a verified sending domain before adding other testers. Test delivery of verification and recovery messages from the staging URL. The [Resend test-sender guide](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain) describes this limit.
- Add a separate staging `RECEIPT_GEMINI_API_KEY` when ready to test uploads. Use synthetic or redacted receipts for staging and verify the provider's billing and data handling before processing personal receipts. With no key, testers can split bills manually.
- Before sharing staging, verify password reset revokes two existing sessions, workspace data persists after a fresh login, and an account outside the tester list cannot register. With a scanning key, run a synthetic upload through review, import, and settlement. The public demo uses its own service and database.

## 2. Prepare the database and hosting

1. For the existing deployment, open the `tablio-demo` service in Reiner’s Render workspace. It deploys from `codex/tablio-demo-phase-1` in `rluminto/Tablio`. For a fresh installation, create a Neon database and select the repository, branch, and root `render.yaml` in Render’s **New Blueprint** flow. Review the proposed resources before applying the Blueprint. Give the service a distinct name if it will run alongside an existing deployment.
2. Copy the Neon PostgreSQL connection URL with `sslmode=require`. Use a role that can apply schema migrations. Set the value in Render’s **Environment** settings. Keep local `.env` files and real credentials out of Git.
3. Set or generate the required values below. Keep `JWT_SECRET` stable across deploys so active sessions stay valid. Outside Render, generate one with `node -p "require('node:crypto').randomBytes(32).toString('base64url')"` and store it as a secret.

| Variable | Hosted demo value |
| --- | --- |
| `DATABASE_URL` | Neon PostgreSQL URL with `sslmode=require` |
| `JWT_SECRET` | Render-generated random secret or an equivalent private value, at least 32 characters |
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `22` on Render |
| `SKIP_INSTALL_DEPS` | `true` on Render. The build runs the pinned pnpm install. |
| `PORT` | Supplied by Render. For another host, use the port it assigns. |
| `APP_BASE_URL` | Omit on Render to use `RENDER_EXTERNAL_URL`. Set an explicit HTTPS origin for a custom domain or another host. |
| `ALLOWED_ORIGINS` | Leave unset for same-origin hosting. Use a comma-separated list of exact HTTPS origins for separate browser clients. |
| `VITE_API_URL` | `/graphql` at build time |
| `ENABLE_GRAPHQL_WS`, `VITE_ENABLE_GRAPHQL_WS` | `false` by default. Enable both together if deploying subscriptions. |
| `EMAIL_DELIVERY` | `disabled` for the public demo |
| `RECEIPT_GEMINI_API_KEY` | Optional Render secret that enables live sample scans |
| `RECEIPT_SCAN_MODE`, `RECEIPT_DAILY_LIMIT` | `sample`, `12` for the public demo |
| `LOG_LEVEL` | `info` by default |
| `ERROR_WEBHOOK_URL`, `ERROR_WEBHOOK_TOKEN` | Optional HTTPS telemetry destination and its credential |

With `EMAIL_DELIVERY=smtp`, set `EMAIL_FROM`, `SMTP_HOST`, and `SMTP_PORT`. Set `SMTP_SECURE` to match the provider and supply `SMTP_USER` and `SMTP_PASS` together if the provider requires authentication. Confirm your host can reach the provider’s SMTP endpoint before enabling signup and recovery.

## 3. Deploy

The Render build installs from the frozen lockfile, builds the web and API bundles, and runs `pnpm --filter @tablio/api db:migrate:deploy`. Render starts `pnpm start` only after the build and migrations succeed. The Blueprint sets `/ready` as the HTTP health check. For a service created manually, set that path under **Settings → Health Checks**. The browser sends `Authorization: Bearer` headers. The API issues no auth cookies and cross-origin credentialed requests are disabled.

Push the release to the linked branch and confirm the expected Git commit becomes live. Review build and runtime logs if the deploy fails. Before a schema change, verify the migration on a database branch. A Render rollback restores application code. Assess database compatibility before rolling back a release that applied migrations.

## 4. Verify the live URL

1. Open `/health` and `/ready`. Both should return HTTP 200 with `{"ok":true}`. `/health` checks the process. `/ready` also checks PostgreSQL and returns 503 if it cannot connect.
2. Open `/auth` and select **Try demo account**. Under **Try a receipt**, open **Deli lunch**, change the grand total from $23.21 to $23.20, and add the receipt. Open **See who pays whom** and reload. The $23.20 total should persist.
3. Open **Coffee run** and import the balanced $18.47 receipt. A fresh private browser window should open an independent workspace with both original examples.
4. If a Gemini key is configured, open **Dinner at Juniper → Edit bill → Scan sample receipt** and confirm it returns a review. The public demo accepts the bundled image. The daily limit is shared, with up to two live scans per demo workspace.

For local uploads, use `RECEIPT_SCAN_MODE=upload` in `apps/api/.env`. JPEG, PNG, and WebP images up to 2 MB are accepted. Review [Gemini API pricing and data use](https://ai.google.dev/gemini-api/docs/pricing) before enabling uploads of real receipts. See [the receipt benchmark](benchmarks/receipts/latest.md) for measured results and [the operations runbook](OPERATIONS.md) for diagnostics.
