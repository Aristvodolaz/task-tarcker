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
- API modules: `apps/api/src/{auth,projects,issues,saved-views,health}`. Tenant rules: ADR-0005 and `issues.service.ts`.
- Tests: `apps/api/test/api.e2e.ts`, `apps/web/e2e/`.
- Plan: `docs/TASKS.md`. Honest status: `docs/FEATURE_MATRIX.md`. Gaps: `docs/KNOWN_ISSUES.md`.

## Next steps (in order)
1. Phase 1 close-out: T1.8 verify Docker Compose on a machine with Docker; T1.9 CI.
2. Phase 2: сделано, кроме T2.5 (сброс пароля, нужен почтовый провайдер).
2a. Phase 3: доска, таблица с серверными сортировкой, поиском и курсором (ADR-0009, ADR-0014), тёмная тема. Открыты T3.1 (Radix, a11y), виртуализация T3.3 и T3.4 (Tiptap).
3. Security items in KNOWN_ISSUES (cookie session, rate limits) before any real data.

## Watch out for
- Don't run the API with `tsx`; use the compiled build (see KNOWN_ISSUES).
- Tests truncate tables in `komus_test` only. Never point the test setup at `komus`.

## Аудит и следующий план (2026-12-02)

Перед новой реализацией прочитать [YOUTRACK_AUDIT.md](YOUTRACK_AUDIT.md) и выполнять [CLAUDE_BACKLOG.md](CLAUDE_BACKLOG.md) с обновлением чекбоксов после проверок. C02, C01, W01, W02, W03 и W04 (очередь и сохранённые виды) закрыты. Следующий шаг: W05 (форматированное описание). Подробности: [YOUTRACK_IMPLEMENTATION_PLAN.md](YOUTRACK_IMPLEMENTATION_PLAN.md).
