# Deploy the Tablio demo

One Render web service serves the React app and GraphQL API on the same URL. Neon provides PostgreSQL. The public demo uses private two-hour workspaces with sample groups, items, and settlements.

## Prepare the release

Use Node.js 22.15 or newer in the Node 22 line and pnpm 9.12.1.

```powershell
pnpm install --frozen-lockfile
pnpm verify
pnpm test:db
pnpm test:e2e:live
```

Run the database checks against a migrated test database. Push the reviewed release branch to the GitHub repository connected to Render. Keep local environment files out of Git.

## Create the database and service

1. Create a Neon project and copy its PostgreSQL connection string with SSL enabled. Use a fresh database for the demo.
2. In Render, create a Blueprint from the release branch. The repository's `render.yaml` configures the web service, native Node build, Prisma migrations, and readiness check.
3. Enter the Neon connection string as `DATABASE_URL`. Render generates and retains `JWT_SECRET`.
4. Deploy. Render supplies the public origin via `RENDER_EXTERNAL_URL`. Set `APP_BASE_URL` explicitly if you switch to a custom domain.

The React build uses `VITE_API_URL=/graphql`. The demo config sets `EMAIL_DELIVERY=disabled` and offers one-click access on the sign-in page. Local development uses `EMAIL_DELIVERY=log`. Registered-account deployment with verification and recovery needs an outbound email provider that supports the host's network.

## Receipt scans

Each demo workspace includes two editable receipt drafts. **Coffee run** balances at $18.47. **Deli lunch** has a printed total of $23.21 and a calculated total of $23.20. Change the grand total to $23.20 to add the deli items and see the settlement. These examples are preloaded and work without a Gemini key. `pnpm db:seed` seeds the same examples for the local template workspace and preserves existing receipts when repeated.

Set `RECEIPT_GEMINI_API_KEY` in the Render environment to enable scans. Leave `RECEIPT_SCAN_MODE=sample` for the public demo. It sends the bundled synthetic receipt to Gemini and uses a shared limit of 12 scans per UTC day and two per demo workspace. New scans do not modify a bill until someone reviews and adds the items.

For local upload testing, put the key in `apps/api/.env` and set `RECEIPT_SCAN_MODE=upload`. JPEG, PNG, and WebP images up to 2 MB are accepted. Images go to Gemini for extraction and Tablio stores the extracted fields and scan metadata. See [Gemini API pricing and data use](https://ai.google.dev/gemini-api/docs/pricing) before enabling uploads of real receipts.

Run `pnpm eval:receipts --check-fixtures` to validate the synthetic set without a key, or `pnpm eval:receipts` for real model calls and the [benchmark report](benchmarks/receipts/latest.md).

## Verify the public URL

1. Open `/health` and `/ready`. Both should return HTTP 200 when the app and database are available.
2. Open `/auth` directly. Select **Try demo account**, then choose **Deli lunch** under **Try a receipt**.
3. Correct the grand total, add the receipt, and select **See who pays whom**. Reload the summary and verify that $23.20 persists.
4. Repeat in a private window. The examples should open with their original values.

The Render free service can sleep during idle periods. Open the demo before an interview so the first request has time to wake it up.
