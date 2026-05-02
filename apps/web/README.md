# Web

React 18 SPA built with Vite 5, Apollo Client 3, and Tailwind CSS v4.

## Features

- Email/password authentication (sign-up and sign-in)
- Dashboard with recent bills and quick create
- Full bill editor: items, participants, weighted shares, adjustments, settlements
- Receipt upload with OCR result review (apply/dismiss extracted items)
- Friends management (add, accept, decline, remove)
- Groups with member management and shared bill history
- Real-time bill updates via GraphQL subscriptions
- Dark theme with responsive design
- Loading states, empty states, error handling
- Accessible form controls and keyboard navigation

## Scripts

- `pnpm dev` — Vite dev server (http://localhost:5173)
- `pnpm build` — production build
- `pnpm preview` — preview production build
- `pnpm test` — Vitest + Testing Library (28 tests)
- `pnpm lint` — type-check with `tsc --noEmit`

## API endpoint

The Apollo client reads `VITE_API_URL` (default `http://localhost:4000/graphql`). Ensure the API `ALLOWED_ORIGINS` includes your dev origin (e.g. `http://localhost:5173`).

## Dev checklist

- Set API env: `ALLOWED_ORIGINS=http://localhost:5173`
- Web env: create `.env.local` with `VITE_API_URL=http://localhost:4000/graphql` if different from default
- Run `pnpm dev` in both `apps/web` and `apps/api` (or use Docker Compose)
