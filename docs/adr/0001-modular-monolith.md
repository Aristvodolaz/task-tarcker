# ADR-0001: Modular monolith with pnpm workspaces

- Status: Accepted
- Date: 2026-11-26

## Context
The product needs multi-tenant task tracking with auth, projects, issues, later comments, attachments, notifications and search. A small team will build and operate it. Microservices would add network boundaries, deployment and tracing cost before any module boundary is proven.

## Decision
One deployable API (`apps/api`) organized as NestJS feature modules (`auth`, `projects`, `issues`, `health`, later `comments`, `notifications`, ...). One web app (`apps/web`). Shared TypeScript packages can live in `packages/*`. Modules talk through their services, not each other's database tables.

## Consequences
- Simple deploys and transactions across a module's tables.
- Module boundaries must be enforced by code review and by keeping each module's data access inside its own service.
- Can split a module out later if load or ownership demands it.
