# API

GraphQL Yoga 5 + Prisma 5 API server with JWT authentication, authorization guards, subscriptions, and PostgreSQL persistence.

## Features

- JWT-based email/password authentication with bcryptjs
- Authorization guards on bill and group operations
- Zod input validation on mutations
- Friends and groups management
- Bill items, weighted shares, adjustments, and settlements
- GraphQL subscriptions for live bill updates
- Structured logging with pino
- Graceful shutdown handling

## Environment

Copy `.env.example` to `.env` and set:

```env
NODE_ENV=development
PORT=4000
DATABASE_URL=postgresql://user:password@host:5432/tablio?sslmode=require
JWT_SECRET=dev-secret-change-me
ALLOWED_ORIGINS=http://localhost:5173
LOG_LEVEL=debug
```

## Commands

- `pnpm --filter @tablio/api db:generate`
- `pnpm --filter @tablio/api db:migrate:deploy`
- `pnpm --filter @tablio/api dev`
- `pnpm --filter @tablio/api test`
- `pnpm --filter @tablio/api test:db`
- `pnpm --filter @tablio/api build`

`test` runs fast unit tests and skips Postgres-backed integration suites by default. Use `test:db` when `DATABASE_URL` points at a migrated database.

GraphQL endpoint: http://localhost:4000/graphql

Responses include an `x-request-id` header, and the API logs structured request completion records for production debugging.
