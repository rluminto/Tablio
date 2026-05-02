# API

GraphQL Yoga 5 + Prisma 5 API server with JWT authentication, real-time subscriptions, and S3/SQS integration.

## Features

- JWT-based email/password authentication (bcryptjs)
- Authorization guards on all mutations
- Zod input validation on every mutation
- GraphQL subscriptions for real-time bill updates
- S3 presigned URL generation for receipt uploads
- SQS message publishing for background OCR processing
- Friends and groups management
- Settlement optimization (minimal transfers)
- Structured logging with pino
- Graceful shutdown handling

## Env

Copy `.env.example` to `.env` and adjust as needed:

```
NODE_ENV=development
PORT=4000
DATABASE_URL=postgresql://tablio:tablio@localhost:5435/tablio
JWT_SECRET=dev-secret-change-me
ALLOWED_ORIGINS=http://localhost:5173
S3_BUCKET=tablio-receipts
S3_REGION=us-east-1
S3_ENDPOINT=http://localhost:4566
AWS_ACCESS_KEY_ID=test
AWS_SECRET_ACCESS_KEY=test
S3_PRESIGN_EXPIRES=900
SQS_QUEUE_URL=http://localhost:4566/000000000000/receipt-processing
```

## Commands

- `pnpm install`
- `pnpm --filter @tablio/api prisma:generate`
- `pnpm --filter @tablio/api dev`
- `pnpm --filter @tablio/api test`

GraphQL endpoint: http://localhost:4000/graphql

## Tests

50 unit tests covering auth utilities, input validation, resolver helpers, settlement logic, and currency formatting.
