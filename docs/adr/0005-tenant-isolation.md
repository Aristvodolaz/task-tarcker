# ADR-0005: Tenant isolation enforced in the application layer

- Status: Accepted (PostgreSQL row-level security is a planned defence-in-depth step)
- Date: 2026-11-26

## Context
Every business row belongs to a workspace (tenant). A leak between tenants is a critical defect, so isolation must not depend on each UI call remembering a filter.

## Decision
- The tenant id comes only from the verified token plus the membership check (ADR-0004). Request bodies and query strings never supply `tenantId`.
- Every read or write of a tenant-owned table includes `tenantId` in its `where`. Lookups by id use `findFirst({ where: { id, tenantId } })`, so a foreign id is indistinguishable from a missing one (404).
- References across rows (for example an assignee) are validated against the same tenant before writing.
- Integration tests in `apps/api/test/api.e2e.ts` cover cross-tenant read, update and list access, and cross-tenant assignee rejection.

## Consequences
- Each new query needs a tenant filter. Reviewers must check it. Tests must cover it.
- PostgreSQL RLS (per-request `SET app.tenant_id`) is the next layer. Adding it is a new ADR and migration.
