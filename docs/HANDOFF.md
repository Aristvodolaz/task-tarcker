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
2. Phase 2: сделано, кроме T2.5 (сброс пароля, нужен почтовый провайдер).
2a. Phase 3: сделаны доска, таблица с сортировкой и поиском, проверка фона тёмной темы (ADR-0009). Открыты T3.1 (Radix, a11y), T3.3 (виртуализация), T3.4 (Tiptap). Сначала разобрать нестабильный клик в phase2 на desktop (KNOWN_ISSUES, раздел Phase 3).
3. Security items in KNOWN_ISSUES (cookie session, rate limits) before any real data.

## Watch out for
- Don't run the API with `tsx`; use the compiled build (see KNOWN_ISSUES).
- Tests truncate tables in `komus_test` only. Never point the test setup at `komus`.

## Аудит и следующий план (2026-12-02)

Перед новой реализацией прочитать [YOUTRACK_AUDIT.md](YOUTRACK_AUDIT.md) и выполнять [CLAUDE_BACKLOG.md](CLAUDE_BACKLOG.md) с обновлением чекбоксов после проверок. Claude реализовал редактирование карточки (`2f28a01`) и основу сроков (`a3f7299`). Следующий шаг: исправить невалидные даты/композицию фильтров и принять сроки (C02), затем закрыть остаток карточки (C01). Подробности: [YOUTRACK_IMPLEMENTATION_PLAN.md](YOUTRACK_IMPLEMENTATION_PLAN.md).
