# Handoff

## Run it locally (Windows, no Docker)
1. Install Node 22 and pnpm 9 (`npm i -g pnpm@9`).
2. `pnpm install` at the repo root.
3. Start PostgreSQL: `cd apps/api; node scripts/local-postgres.mjs` (keep it running; port 5544).
4. Create `apps/api/.env` from `.env.example`; set `JWT_SECRET` to 32+ random characters.
5. Migrate dev DB: `pnpm --filter @komus/api db:migrate`.
6. API: `pnpm --filter @komus/api dev` (port 3001). Web: `pnpm --filter @komus/web build` then `pnpm --filter @komus/web start` (port 3000).
7. Tests: `pnpm --filter @komus/api test` (uses `komus_test`); E2E: `pnpm --filter @komus/web e2e`.

## Where to look
- API modules: `apps/api/src/{auth,projects,issues,health}`. Tenant rules: ADR-0005 and `issues.service.ts`.
- Tests: `apps/api/test/api.e2e.ts`, `apps/web/e2e/`.
- Plan: `docs/TASKS.md`. Honest status: `docs/FEATURE_MATRIX.md`. Gaps: `docs/KNOWN_ISSUES.md`.

## Next steps (in order)
1. Phase 1 close-out: T1.8 verify Docker Compose on a machine with Docker; T1.9 CI.
2. Phase 2 remainder: role gates on project/issue actions, role change and removal (T2.2b), comments (T2.3), activity history (T2.4), password reset (T2.5, needs mail provider).
3. Security items in KNOWN_ISSUES (cookie session, rate limits) before any real data.

## Watch out for
- Don't run the API with `tsx`; use the compiled build (see KNOWN_ISSUES).
- Tests truncate tables in `komus_test` only. Never point the test setup at `komus`.
