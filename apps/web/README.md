# Web

React 18 SPA built with Vite, Apollo Client, React Router, TypeScript, and Tailwind CSS.

## Features

- Email/password authentication
- Dashboard with bill metrics, filters, and quick create
- Full bill editor for participants, items, weighted shares, adjustments, and payer
- Bill summary with optimized settlements and confirmation
- Friends management
- Groups with member management and shared bill history
- Responsive UI with loading, empty, and error states

## Scripts

- `pnpm dev` - Vite dev server at http://localhost:5173
- `pnpm build` - production build
- `pnpm preview` - preview production build
- `pnpm test` - Vitest + Testing Library
- `pnpm test:a11y` - axe accessibility checks for public routes
- `pnpm test:e2e e2e/bill-flow.spec.ts --project=chromium` - landing/auth smoke test
- `pnpm test:e2e --project=chromium` - Playwright specs; live API/database flow is skipped unless enabled
- `pnpm test:e2e e2e/responsive.spec.ts --project=chromium` - mobile/desktop overflow checks
- `pnpm test:e2e e2e/runtime.spec.ts --project=chromium` - browser page/console error checks
- `pnpm --filter @tablio/web test:e2e e2e/comprehensive-flow.spec.ts --project=chromium` - live browser flow; set `RUN_LIVE_E2E=true`, `DATABASE_URL`, and `JWT_SECRET`
- `pnpm lint` - type-check with `tsc --noEmit`

## API Endpoint

The Apollo client uses `http://localhost:4000/graphql` in development and same-origin `/graphql` in production. Set `VITE_API_URL` to override the default.

## Dev Checklist

- API env: `ALLOWED_ORIGINS=http://localhost:5173`
- Web env: `VITE_API_URL=http://localhost:4000/graphql`
- Run `pnpm dev` from the repo root, or run API and web separately with `pnpm dev:api` and `pnpm dev:web`.
