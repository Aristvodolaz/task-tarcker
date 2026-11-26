# ADR-0002: Prisma as ORM with PostgreSQL

- Status: Accepted (pins Prisma 6.19.x)
- Date: 2026-11-26

## Context
We need typed access, migrations committed to git, and transactions for number allocation and membership checks. Options: Prisma, TypeORM, Drizzle.

## Decision
Prisma 6 with `prisma migrate` (SQL migrations in `apps/api/prisma/migrations`). Prisma 7 changed the configuration model (`prisma.config.ts`, driver adapters); we stay on 6 until that migration is planned.

## Consequences
- Generated, typed client; migrations are reviewable SQL.
- Raw SQL is used only for health checks and test truncation.
- Upgrading to Prisma 7 is a separate task with its own ADR.
