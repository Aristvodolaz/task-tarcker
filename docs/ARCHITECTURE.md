# Architecture

## Shape
```
Browser (Next.js 15, apps/web)
   │  HTTPS JSON, Authorization: Bearer <JWT>
   ▼
API (NestJS 11, apps/api)  ── modules: auth, projects, issues, health
   │  Prisma 6
   ▼
PostgreSQL 17
```
Planned, not yet built: Redis + BullMQ (notifications, background jobs), S3-compatible storage via MinIO (attachments), OpenTelemetry export. See `docs/adr/` and TASKS.md.

## Request path (implemented)
1. `AuthGuard` verifies the JWT (`jose`, HS256) and loads the membership row for `(tid, sub)`. Failure → 401.
2. The controller parses the body with Zod (`parseBody`). Failure → 400 with field issues.
3. The service runs queries constrained by the guard's `tenantId`. Cross-tenant ids → 404.
4. Multi-row writes (issue number allocation, workspace creation) run in `prisma.$transaction`.

## Data model
See `docs/ERD.md`.

## Decisions
ADRs live in `docs/adr/`. Current: 0001 modular monolith, 0002 Prisma, 0003 local PostgreSQL without Docker, 0004 auth, 0005 tenant isolation, 0006 frontend stack.
