# Tablio Technical Specification

## Overview

Tablio is a TypeScript bill-splitting application built as a pnpm monorepo. The cleaned demo ships the core product without Docker, OCR workers, S3, or queue infrastructure.

## Architecture

| Package | Role |
| --- | --- |
| `apps/api` | GraphQL Yoga server for auth, groups, bills, items, settlements, and subscriptions |
| `apps/web` | React 18 SPA using Vite, Apollo Client, React Router, and TypeScript |
| `packages/shared` | Pure TypeScript domain logic for split math and settlement optimization |

## Tech Stack

| Layer | Technology |
| --- | --- |
| Language | TypeScript 5.6 |
| Frontend | React 18, React Router v6, Apollo Client 3, lucide-react |
| Backend | GraphQL Yoga 5, Prisma 5, PostgreSQL, Zod, bcryptjs, pino |
| Testing | Vitest, Testing Library, Playwright |
| Tooling | pnpm 9.12, GitHub Actions |
| Deployment | Vercel web, Render API, Neon Postgres |

## Data Model

| Table | Description |
| --- | --- |
| `User` | Account identity, email, name, password hash |
| `Friend` | Friend request and friendship state |
| `Group` | Named shared space owned by a user |
| `GroupMember` | User membership and display name inside a group |
| `Bill` | Bill title, currency, status, creator, payer, rounding strategy |
| `BillParticipant` | People included in a bill |
| `Item` | Bill item with quantity and unit price in cents |
| `ItemShare` | Participant share weight for an item |
| `Adjustment` | Tax, tip, or discount allocation |
| `Settlement` | Computed payment from one participant to another |

## Domain Engine

- `computeSubtotals(items, shares, participants)` calculates per-participant item subtotals.
- `allocateAdjustments(subtotals, adjustments)` distributes tax, tip, and discounts.
- `applyRounding(amounts, strategy)` rounds while preserving totals.
- `optimizeSettlements(balances)` minimizes the number of transfers.

## GraphQL API

### Queries

- `health`
- `me`
- `bill(id)`
- `bills(limit, offset)`
- `friends`
- `pendingFriendRequests`
- `groups`
- `group(id)`

### Mutations

- Auth: `signUp`, `signIn`
- Bills: `createBill`, `updateBill`, `deleteBill`, `publishBill`, `finalizeBill`
- Participants: `joinBill`, `removeParticipant`, `setPayer`, `confirmParticipant`
- Items: `addItem`, `updateItem`, `deleteItem`, `setItemParticipants`
- Adjustments and settlements: `setAdjustments`, `computeSettlement`
- Friends: `sendFriendRequest`, `respondFriendRequest`, `removeFriend`
- Groups: `createGroup`, `addGroupMember`, `removeGroupMember`
- Presence: `updatePresence`

### Subscriptions

- `billUpdated(billId)`
- `presenceUpdated(billId)`

## Security

- Passwords are hashed with bcryptjs.
- API requests use JWT bearer auth.
- GraphQL resolvers use authorization guards before bill/group mutations.
- Zod validates mutation inputs.
- CORS is restricted through `ALLOWED_ORIGINS`.

## Environment Variables

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | JWT signing key, at least 32 characters in production |
| `ALLOWED_ORIGINS` | Comma-separated allowed web origins |
| `PORT` | API port, default `4000` |
| `LOG_LEVEL` | API log verbosity, default `info` in production |
| `VITE_API_URL` | Web app GraphQL endpoint |

## CI/CD

GitHub Actions runs install, Prisma generation, typecheck, shared tests, API tests, web tests, and Playwright E2E. Deployment is handled directly by Vercel and Render from this repository.

## Observability

The API emits structured request logs with `requestId`, method, path, status code, and duration. Responses include an `x-request-id` header so support reports can be correlated with Render logs.
