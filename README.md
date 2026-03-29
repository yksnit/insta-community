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

## API Documentation

Base URL: `http://localhost:3333/api`

- JSON API (`Content-Type: application/json`)
- No auth middleware is enabled in this repo yet

### Status Enums

- `PermissionStatus`: `DISCOVERED | PERMISSION_REQUESTED | APPROVED | REJECTED | REVOKED | PUBLISHED`
- `PublishJobStatus`: `QUEUED | PROCESSING | PUBLISHED | FAILED`
- `IngestionRunStatus`: `STARTED | COMPLETED | FAILED`
- `IngestionProcessStatus`: `STARTED | COMPLETED | FAILED | SKIPPED`

### 1) Health

#### `GET /api`

Returns service status.

Response:

```json
{
  "message": "i.love.abudhabi API is running"
}
```

### 2) Candidate Discovery + Permission Queue

#### `POST /api/candidates`

Create a candidate from a discovered Instagram post.

Request body:

```json
{
  "sourcePostUrl": "https://www.instagram.com/p/xxxx/",
  "creatorHandle": "creator_handle",
  "matchedHashtag": "#abudhabi",
  "caption": "optional caption"
}
```

Notes:

- `sourcePostUrl` must be a valid URL.
- `creatorHandle` is normalized (leading `@` removed, lowercased).
- `matchedHashtag` is normalized to lowercase and stored with leading `#`.
- Duplicate `sourcePostUrl` returns `409 Conflict`.

Success response: `PermissionQueueItem`

```json
{
  "permissionId": "clx...",
  "status": "DISCOVERED",
  "sourcePostUrl": "https://www.instagram.com/p/xxxx/",
  "matchedHashtag": "#abudhabi",
  "caption": "optional caption",
  "creatorHandle": "creator_handle",
  "discoveredAt": "2026-03-22T00:00:00.000Z",
  "requestedAt": null,
  "approvedAt": null,
  "rejectedAt": null,
  "requestMessage": null,
  "consentProofText": null,
  "rejectionReason": null,
  "publishedAt": null,
  "publishedPostUrl": null
}
```

#### `GET /api/permissions/pending`

Returns queue items with status:

- `DISCOVERED`
- `PERMISSION_REQUESTED`

Response: `PermissionQueueItem[]`

#### `GET /api/permissions/approved-ready`

Returns queue items with status:

- `APPROVED`

Response: `PermissionQueueItem[]`

#### `GET /api/permissions/:id/media`

Lazily resolve embeddable media preview for a permission card.

Errors:

- `404 Not Found` if permission id does not exist

Response: `PermissionMediaPreview`

```json
{
  "permissionId": "clx...",
  "sourcePostUrl": "https://www.instagram.com/p/xxxx/",
  "creatorHandle": "creator_handle",
  "caption": "optional caption",
  "embedUrl": "https://www.instagram.com/p/xxxx/embed"
}
```

Notes:

- `embedUrl` is `null` when the source URL cannot be converted to a supported Instagram embed URL.

#### `POST /api/permissions/:id/request`

Move permission from `DISCOVERED` -> `PERMISSION_REQUESTED`.

Request body:

```json
{
  "requestMessage": "optional text sent to creator"
}
```

Errors:

- `404 Not Found` if permission id does not exist
- `400 Bad Request` if current state is not `DISCOVERED`

Success response: `PermissionQueueItem`

#### `POST /api/permissions/:id/approve`

Move permission from `PERMISSION_REQUESTED` -> `APPROVED`.
Also creates a queued publish job immediately.

Request body:

```json
{
  "consentProofText": "screenshot link / legal note / consent evidence"
}
```

Errors:

- `404 Not Found` if permission id does not exist
- `400 Bad Request` if current state is not `PERMISSION_REQUESTED`
- `400 Bad Request` if `consentProofText` is missing/empty

Success response: `PermissionQueueItem`

#### `POST /api/permissions/:id/reject`

Move permission from `DISCOVERED` or `PERMISSION_REQUESTED` -> `REJECTED`.

Request body:

```json
{
  "reason": "optional rejection reason"
}
```

Errors:

- `404 Not Found` if permission id does not exist
- `400 Bad Request` if current state is not `DISCOVERED` or `PERMISSION_REQUESTED`

Success response: `PermissionQueueItem`

### 3) Publish Jobs

#### `GET /api/publish-jobs?limit=50`

List publish jobs ordered by newest first.

Query params:

- `limit` optional, must be positive number, default `50`

Response: `PublishJobItem[]`

```json
{
  "publishJobId": "clx...",
  "permissionId": "clx...",
  "status": "QUEUED",
  "scheduledFor": "2026-03-22T00:00:00.000Z",
  "startedAt": null,
  "completedAt": null,
  "failedAt": null,
  "failureReason": null,
  "publishedPostUrl": null,
  "sourcePostUrl": "https://www.instagram.com/p/xxxx/",
  "creatorHandle": "creator_handle"
}
```

#### `POST /api/publish-jobs/process-now`

Trigger one immediate publish processing cycle.

Response:

```json
{
  "processed": true
}
```

Notes:

- Background publish worker runs automatically every `15s`.
- Current publish implementation is mocked and generates URLs like `https://instagram.com/p/mock-<id-suffix>`.

### 4) Ingestion

#### `POST /api/ingestion/process-now`

Trigger one immediate ingestion run (or return `SKIPPED` when disabled/busy/not configured).

Response: `IngestionProcessResult`

```json
{
  "runId": "clx...",
  "status": "COMPLETED",
  "hashtags": ["abudhabi", "visitabudhabi"],
  "fetchedCount": 10,
  "insertedCount": 3,
  "duplicateCount": 6,
  "invalidCount": 1,
  "failedCount": 0,
  "startedAt": "2026-03-22T00:00:00.000Z",
  "completedAt": "2026-03-22T00:00:03.000Z",
  "errorMessage": null
}
```

#### `GET /api/ingestion/runs?limit=20`

List ingestion runs ordered by newest first.

Query params:

- `limit` optional, default `20`, max `200`

Response: `IngestionRunItem[]`

#### `GET /api/ingestion/posts?hashtag=abudhabi&limit=10&after=<cursor>`

Debug endpoint to fetch posts directly from hashtag fetcher without inserting into DB.

Query params:

- `hashtag` optional, default `abudhabi`
- `limit` optional:
  - omitted -> `1`
  - non-numeric -> fallback `10`
  - final value normalized to integer range `1..50`
- `after` optional cursor for pagination

Response: `DebugHashtagPostsResult`

```json
{
  "hashtag": "#abudhabi",
  "limit": 10,
  "count": 2,
  "nextCursor": "QVFI...",
  "fetchedAt": "2026-03-22T00:00:00.000Z",
  "posts": [
    {
      "sourcePostUrl": "https://www.instagram.com/p/xxxx/",
      "creatorHandle": "creator_handle",
      "caption": "caption text"
    }
  ]
}
```

### Workflow Behavior

- Approving a permission automatically creates a queued publish job.
- Background worker processes queued jobs and marks permissions as published.
- Ingestion worker polls configured hashtags and auto-creates candidates.
- Duplicate source URLs are skipped (in-run and already-existing DB rows).

Data model lives in `prisma/schema.prisma`:

- `Creator`
- `Post`
- `Permission`
- `PublishJob`
- `AuditLog`
- `IngestionRun`

### Ingestion Environment Variables

- `INGESTION_ENABLED=true|false`
- `INGESTION_HASHTAGS=abudhabi,visitabudhabi`
- `INGESTION_POLL_MS=60000`
- `INGESTION_BATCH_SIZE=20`
- `INSTAGRAM_USER_ID=<instagram-business-user-id>`
- `INSTAGRAM_ACCESS_TOKEN=<long-lived-token>`
- `INSTAGRAM_GRAPH_BASE_URL=https://graph.facebook.com/v22.0`
- `INSTAGRAM_GRAPH_RETRY_MAX_ATTEMPTS=3` (retries transient Graph API errors like code `4`)
- `INSTAGRAM_GRAPH_RETRY_BASE_MS=2000` (exponential backoff base delay in milliseconds)

## Docker Troubleshooting

If a previous `docker:up` failed during dependency install, reset volumes once:

```bash
pnpm docker:reset
pnpm docker:up
```
