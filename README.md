# Insta Community Monorepo

Base Nx monorepo for `i.love.abudhabi` with:

- `apps/admin` (Next.js admin dashboard)
- `apps/api` (NestJS backend API)
- `libs/shared-types` (shared domain types)
- `libs/shared-config` (shared runtime/config helpers)

## Requirements

- Node.js 20+
- `pnpm` (enabled via Corepack)
- Docker Desktop (for containerized dev)

## Quick Start (Local)

```bash
pnpm install
pnpm prisma:generate
# run once when DB is available:
# DATABASE_URL=postgres://postgres:postgres@localhost:5432/insta_community pnpm prisma db push
pnpm dev:api
pnpm dev:admin
```

URLs:

- Admin: `http://localhost:3000`
- API: `http://localhost:3333/api`

## Quick Start (Docker + HMR)

```bash
pnpm docker:up
```

Docker services:

- `admin` on `http://localhost:3000`
- `api` on `http://localhost:3333/api`
- `postgres` on `localhost:5432`
- `redis` on `localhost:6379`

Hot reload is configured with polling for Docker Desktop compatibility.
API container automatically runs `prisma db push` on startup to create/update tables.

## Useful Commands

```bash
pnpm dev:admin
pnpm dev:api
pnpm build
pnpm test
pnpm docker:up
pnpm docker:down
pnpm docker:reset
pnpm docker:logs
```

## Project Layout

```text
apps/
  admin/
  api/
  api-e2e/
libs/
  shared-config/
  shared-types/
scripts/
  docker/
```

## Environment

Copy `.env.example` to `.env` when needed and adjust values for your setup.

## Core Permission Workflow (MVP)

Implemented endpoints:

- `POST /api/candidates`
- `GET /api/permissions/pending`
- `GET /api/permissions/approved-ready`
- `POST /api/permissions/:id/request`
- `POST /api/permissions/:id/approve`
- `POST /api/permissions/:id/reject`
- `GET /api/publish-jobs`
- `POST /api/publish-jobs/process-now`
- `POST /api/ingestion/process-now`
- `GET /api/ingestion/runs`

Behavior:

- Approving a permission automatically creates a queued publish job.
- Background worker processes queued jobs and marks permissions as published.
- Ingestion worker polls configured hashtags and auto-creates candidates.
- Duplicate source URLs are skipped (in-run and already-existing DB rows).

Data model lives in `prisma/schema.prisma` (`Creator`, `Post`, `Permission`, `PublishJob`, `AuditLog`, `IngestionRun`).

Ingestion environment variables:

- `INGESTION_ENABLED=true|false`
- `INGESTION_HASHTAGS=abudhabi,visitabudhabi`
- `INGESTION_POLL_MS=60000`
- `INGESTION_BATCH_SIZE=20`
- `INSTAGRAM_USER_ID=<instagram-business-user-id>`
- `INSTAGRAM_ACCESS_TOKEN=<long-lived-token>`
- `INSTAGRAM_GRAPH_BASE_URL=https://graph.facebook.com/v22.0`

## Docker Troubleshooting

If a previous `docker:up` failed during dependency install, reset volumes once:

```bash
pnpm docker:reset
pnpm docker:up
```
