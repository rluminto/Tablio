# Tablio — Product Overview

## Implemented Features

### Authentication & Social
- Email/password sign-up and sign-in (JWT-based)
- Friends list with send/accept/decline request flow
- Groups with member management and shared bill history

### Bills
- Create/edit/delete bills with title, currency, and status tracking
- Participants with display names and customizable weights
- Items with name, quantity, and unit price
- Per-item share assignment with weighted splits
- Adjustments: tax, tip, and discount (even or proportional allocation)
- Rounding strategies: cent, nickel, dollar
- Optimized settlement computation (minimal transfers)
- Bill finalization (locks editing)

### Receipt OCR
- Upload receipt image (S3 presigned URL)
- Background OCR processing via SQS → Worker pipeline
- Tesseract.js extraction with sharp image preprocessing
- Extracted items presented for user review (apply or dismiss)

### Real-time
- GraphQL subscriptions for live bill updates
- Optimistic UI updates via Apollo Client cache

### UX
- Responsive dark-theme UI (Tailwind CSS v4)
- Loading states, empty states, error boundaries
- Accessible form controls with keyboard navigation
- Document title updates per page

## Page Structure

| Route | Page | Description |
|-------|------|-------------|
| `/` | Landing | Hero section, feature highlights, auth CTAs |
| `/auth` | Auth | Sign-in and sign-up forms with validation |
| `/dashboard` | Dashboard | Recent bills list, create bill button |
| `/bill/:billId` | Bill Detail | Full bill editor — fill in items, participants, shares, adjustments, receipt upload |
| `/bill/:billId/summary` | Bill Summary | Review totals, settlement optimization, confirm payments, finalize and share |
| `/friends` | Friends | Friend list, send/accept/decline requests |
| `/groups` | Groups | Create/view groups, group members, group bills |

## Application Structure

### Frontend (apps/web)
- **Pages**: Landing, Auth, Dashboard, BillDetail, BillSummary, Friends, Groups
- **Components**: Bill editor panels (items, participants, adjustments, settlements), layout shell, reusable UI primitives
- **State**: Apollo Client cache (server state) + React local state (UI)
- **Styling**: Tailwind CSS v4 with CSS custom properties for theming

### Backend (apps/api)
- GraphQL Yoga 5 with Prisma ORM
- JWT authentication + authorization guards
- Zod input validation on all mutations
- S3 presigned URL generation for receipt uploads
- SQS message publishing for background OCR
- Structured logging with pino

### Worker (apps/worker)
- SQS long-polling with graceful shutdown
- sharp image preprocessing pipeline
- Tesseract.js OCR text extraction
- Receipt text → structured items parser
- Database persistence of extracted items

### Shared (packages/shared)
- Split math (subtotal computation with weighted shares)
- Adjustment allocation (proportional and even distribution)
- Rounding strategies (cent, nickel, dollar)
- Settlement optimization (greedy minimal transfers)
