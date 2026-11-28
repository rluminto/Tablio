# Tablio Product Overview

## Product Goal

Tablio helps small groups turn a messy shared bill into a clear settlement plan. The portfolio demo focuses on the complete manual split flow: create a bill, add people, enter items, assign shares, add adjustments, and confirm settlement status.

## Implemented Features

### Authentication and Social

- Email/password sign-up and sign-in with JWT auth
- Friends list with send, accept, decline, and remove flows
- Groups with member management and shared bill history

### Bills

- Create, edit, and delete draft bills
- Add participants by display name
- Add items with quantity and unit price
- Assign per-item weighted shares
- Add tax, tip, and discount adjustments
- Round totals by cent, nickel, or dollar
- Compute optimized settlements with minimal transfers
- Publish bills for review and finalize them when settled
- Participant confirmation on the summary page

### UX

- Responsive UI for desktop and mobile-width demos
- Dashboard summaries for drafts, active bills, and finalized bills
- Clear empty states, loading states, and toast feedback
- Keyboard-accessible form controls and dialogs

## Page Structure

| Route | Page | Description |
| --- | --- | --- |
| `/` | Landing | Hero section, feature highlights, quick bill CTA |
| `/auth` | Auth | Sign-in and sign-up forms |
| `/dashboard` | Dashboard | Bill list, filters, metrics, create bill dialog |
| `/bill/:billId` | Bill Detail | Bill editor for participants, items, shares, adjustments, and payer |
| `/bill/:billId/summary` | Bill Summary | Totals, settlement plan, payment confirmation, finalization |
| `/friends` | Friends | Friend list and requests |
| `/groups` | Groups | Group creation, group members, and group bills |

## Application Structure

### Frontend (`apps/web`)

- React 18 SPA with Vite
- Apollo Client for GraphQL state
- Route pages for landing, auth, dashboard, bills, friends, and groups
- Reusable UI primitives and bill editor components

### Backend (`apps/api`)

- GraphQL Yoga server
- Prisma ORM with PostgreSQL
- JWT auth and authorization guards
- Zod input validation on mutations
- Structured logging with pino

### Shared (`packages/shared`)

- Split math
- Adjustment allocation
- Rounding strategies
- Settlement optimization

## Non-Goals For This Demo

- In-app money movement
- Receipt OCR or background workers
- Native mobile app
- Multi-tenant admin controls
