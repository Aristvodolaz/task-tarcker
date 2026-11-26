# Working notes for Claude sessions

- Read `docs/HANDOFF.md`, `docs/PROGRESS.md`, `docs/TASKS.md` first.
- Priority order: business-logic correctness, security, functionality, architecture, UX, performance, scalability, maintainability, docs.
- Tenant rule: every query on a tenant-owned table filters by `tenantId` from the verified token. Never take `tenantId` from a request body or query (ADR-0005).
- Run the API from compiled output (`pnpm --filter @komus/api build && node dist/main.js`). `tsx` breaks Nest DI.
- No mocks or static data in production code. Tests use the real local PostgreSQL.
- Don't mark a feature Done without a passing automated test or a Playwright run; update `docs/FEATURE_MATRIX.md` and `docs/PROGRESS.md` in the same change.
- Use ADRs for technical choices (`docs/adr/`, next number 0007).
- Commit small Conventional Commits locally. Do not push.
- Don't install third-party skills or MCP servers without reviewing their source.
