# Komus Track

Enterprise task and project tracker. Modular monolith: NestJS API, Next.js web app, PostgreSQL.

**Status:** early. Workspaces, sign-in, projects and issues work end to end and are tested. Most roadmap items are not started. See [docs/FEATURE_MATRIX.md](docs/FEATURE_MATRIX.md) for the honest status of every requirement.

## Layout
```
apps/api    NestJS 11 + Prisma 6 (PostgreSQL)
apps/web    Next.js 15 App Router + Tailwind 4 + TanStack Query + Zustand
docs/       PRD, architecture, ERD, ADRs, tasks, progress, handoff
```

## Quick start
See [docs/HANDOFF.md](docs/HANDOFF.md) for the Windows steps without Docker.

## Tests
- `pnpm --filter @komus/api test` — integration tests against a real PostgreSQL.
- `pnpm --filter @komus/web e2e` — builds the API, then runs Playwright on desktop and mobile viewports.

## Documentation
- [CONTRIBUTING.md](CONTRIBUTING.md), [CHANGELOG.md](CHANGELOG.md), [AGENTS.md](AGENTS.md), [CLAUDE.md](CLAUDE.md)
- [docs/adr/](docs/adr/) — architecture decisions
- [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) — limits and open security items
# task-tarcker
