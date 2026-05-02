# Tablio — Technical Specification

## Overview

Tablio is a production-grade, real-time collaborative bill-splitting application. Users can create bills, add items, assign participants with weighted shares, apply adjustments (tax/tip/discount), upload receipt images for OCR extraction, and compute optimized settlements — all in real time via GraphQL subscriptions.

## Architecture

Monorepo using pnpm workspaces with four packages:

| Package | Role |
|---------|------|
| `apps/api` | GraphQL Yoga 5 server — auth, CRUD, subscriptions, S3 presigned URLs, SQS publishing |
| `apps/web` | React 18 SPA — Vite 5, Apollo Client 3, Tailwind CSS v4, TypeScript 5.6 |
| `apps/worker` | SQS consumer — Tesseract.js OCR, sharp image preprocessing, receipt text parsing |
| `packages/shared` | Pure TypeScript — split math, rounding strategies, settlement optimization |

Supporting infrastructure: Docker multi-stage builds, nginx with security headers, LocalStack (S3 + SQS), GitHub Actions CI.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Language | TypeScript 5.6 (strict, everywhere) |
| Frontend | React 18, React Router v6, Apollo Client 3, Tailwind CSS v4.2, lucide-react |
| Backend | GraphQL Yoga 5, Prisma 5, PostgreSQL 15, Zod validation, bcryptjs, pino logging |
| Worker | SQS long-polling, sharp (greyscale → normalize → sharpen → binarize), Tesseract.js |
| Testing | Vitest (117 tests across 16 files) |
| Tooling | pnpm 9.12, Docker Compose, GitHub Actions |

## Data Model

| Table | Description |
|-------|-------------|
| `User` | `id`, `email` (unique), `name`, `passwordHash`, `createdAt` |
| `Friend` | `userId`, `friendId`, `status` (PENDING/ACCEPTED/DECLINED) |
| `Group` | `id`, `name`, `ownerId` |
| `GroupMember` | `groupId`, `userId`, `role`, `displayName` |
| `Bill` | `id`, `groupId?`, `title`, `currency`, `createdById?`, `status`, `receiptUrl?` |
| `Participant` | `id`, `billId`, `userId?`, `displayName`, `weight` |
| `Item` | `id`, `billId`, `name`, `unitPriceCents`, `quantity` |
| `ItemShare` | `itemId`, `participantId`, `shareWeight` |
| `Adjustment` | `id`, `billId`, `type` (TAX/TIP/DISCOUNT), `amountCents`, `allocation` (EVEN/SUBTOTAL/CUSTOM) |
| `Settlement` | `id`, `billId`, `fromParticipantId`, `toParticipantId`, `amountCents` |
| `ReceiptItem` | `id`, `billId`, `name`, `unitPriceCents`, `quantity`, `source` (OCR/MANUAL) |

## Domain Engine (packages/shared)

Pure, deterministic functions with 37 unit tests:

- `computeSubtotals(items, shares, participants)` — per-participant subtotal based on weighted item shares
- `allocateAdjustments(subtotals, adjustments)` — distribute tax/tip/discount by subtotal ratio or evenly
- `applyRounding(amounts, strategy)` — round to cent (default), nickel, or dollar
- `optimizeSettlements(balances)` — minimize transfer count using greedy balance matching

## GraphQL API

### Queries
`me`, `bill(id)`, `myBills`, `friends`, `myGroups`, `group(id)`, `receiptItems(billId)`

### Mutations
`signUp`, `signIn` — JWT-based email/password authentication
`createBill` (creates draft), `publishBill` (mark draft as open), `updateBill`, `deleteBill`, `finalizeBill`
`addParticipant`, `updateParticipant`, `removeParticipant`
`addItem`, `updateItem`, `deleteItem`
`setItemShares`, `setAdjustments`, `computeSettlement`
`createReceiptUpload` — returns presigned S3 PUT URL
`applyReceiptItems`, `dismissReceiptItems`
`sendFriendRequest`, `respondFriendRequest`, `removeFriend`
`createGroup`, `addGroupMember`, `removeGroupMember`

### Subscriptions
`billUpdated(billId)` — real-time bill change notifications

### Security
- JWT authentication with bcryptjs password hashing
- Authorization guards on all mutations (bill ownership, participant membership)
- Zod input validation on every mutation
- CORS restricted to configured origins
- Rate limiting via nginx

## Worker Pipeline

1. Long-polls SQS for `RECEIPT_UPLOADED` messages (with graceful shutdown via AbortController)
2. Downloads receipt image from S3
3. Preprocesses with sharp: greyscale → normalize → sharpen → threshold binarize
4. Runs Tesseract.js OCR to extract text
5. Parses receipt text into structured line items (name, quantity, price)
6. Saves `ReceiptItem` rows to database for user review

## Frontend Pages

| Route | Page | Description |
|-------|------|-------------|
| `/` | Landing | Hero, features overview, sign-in/sign-up CTAs |
| `/auth` | Auth | Sign in / sign up forms |
| `/dashboard` | Dashboard | Recent bills (draft/open/finalized), create bill, quick actions |
| `/bill/:billId` | Bill Detail | Bill contents editor — items, participants, shares, adjustments, receipt upload |
| `/bill/:billId/summary` | Bill Summary | Final overview — settlement breakdown, confirm payments, finalize bill |
| `/friends` | Friends | Friend list, send/accept/decline requests |
| `/groups` | Groups | Group management, group bills |

## Environments

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Token signing key (min 32 chars) |
| `S3_BUCKET` / `S3_REGION` / `S3_ENDPOINT` | Receipt image storage |
| `SQS_QUEUE_URL` | Background OCR job queue |
| `ALLOWED_ORIGINS` | CORS origins (comma-separated) |
| `PORT` | API server port (default 4000) |

Local ports: API 4000, Web 5173, PostgreSQL 5435, LocalStack 4566.

## CI/CD

GitHub Actions pipeline: install → typecheck → test (shared, API, web, worker in parallel) → Docker build.

## Future Considerations

- Payment integration (Venmo/PayPal deep links)
- Multi-currency with FX rates
- OAuth/SSO providers
- Mobile app (React Native)
- E2E tests with Playwright
