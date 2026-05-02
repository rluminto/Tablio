# Infra

Docker infrastructure for local development and production deployment.

## Local Development (`infra/docker-compose.yml`)

Services: PostgreSQL 15, LocalStack (S3 + SQS).

```bash
docker compose up -d
docker compose down
```

LocalStack auto-creates on startup:
- S3 Bucket: `tablio-receipts`
- SQS Queue: `receipt-processing`

Ports:
- PostgreSQL: 5433 (infra compose) / 5435 (dev compose at repo root)
- LocalStack (S3/SQS): 4566

## Production Dockerfiles (`infra/docker/`)

| File | Description |
|------|-------------|
| `Dockerfile.api` | Multi-stage build for the GraphQL API server |
| `Dockerfile.web` | Multi-stage build — Vite production build served by nginx |
| `Dockerfile.worker` | Multi-stage build for the SQS OCR worker |
| `nginx.conf` | Production nginx config with security headers, gzip, and SPA routing |
