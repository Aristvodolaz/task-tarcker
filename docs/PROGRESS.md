# Progress log

## 2026-11-26 — Phase 0 and Phase 1 (first slice)
- Repository initialised at `D:\work\komus\komus_track` (was an empty folder).
- Phase 0 documents written: PRD, architecture, ERD, ADRs 0001–0006, feature matrix, competitor comparison (unverified), task plan.
- Phase 1 delivered and verified:
  - API integration tests: 12/12 pass against real PostgreSQL 17 (`pnpm --filter @komus/api test`).
  - API typecheck and production build pass.
  - Web typecheck and `next build` pass.
  - Playwright E2E: 4/4 pass (journey + wrong-password, on desktop 1280×800 and mobile 375×812).
## 2026-11-27 — Phase 2, часть 2 (завершение)
- Добавлено: смена роли и удаление участника (ADR-0008), ограничение создания проекта для MEMBER, комментарии к задаче, журнал активности задачи, страница задачи `/issues/[id]`.
- Проверено: API 35/35 (`pnpm --filter @komus/api test`); Playwright 8/8 (phase1, phase2, phase2b; desktop и mobile); типы и сборка веба проходят.
- Не сделано: T2.5 (сброс пароля, подтверждение e-mail) — заблокировано почтовым провайдером.
- Миграции: `phase2_invitations`, `phase2_comments_activity`.

## 2026-11-27 — Phase 2 (collaboration core, part 1)
- Added: members list, invitations by one-time link (ADR-0007), OWNER/ADMIN gate on invite actions, assignee picker on issues, members page, invite-accept page.
- Verified: API integration tests 22/22 (`pnpm --filter @komus/api test`); Playwright 6/6 (phase1 + phase2 journeys, desktop and mobile); web typecheck and build pass.
- Not done in Phase 2: role gates on project/issue actions, role change and member removal, comments (T2.3), activity history (T2.4), password reset and email verification (T2.5).
- Infrastructure note: `pnpm --filter @komus/web e2e` now rebuilds the web app before running. Earlier runs reused a stale web server, which hid UI changes.

- Not done in this slice (Phase 1): Docker Compose verification, CI, invitations, roles enforcement, comments, notifications, attachments, board, search, OpenTelemetry, k6, identity integrations (blocked).
- Incidents: a broad `taskkill` on all Node processes was attempted during debugging and was denied by the permission system. Only specific processes were stopped afterwards.

## 2026-12-02 — Phase 3 (виды и UX)
- Сделано: доска задач с dnd-kit (T3.2), таблица на TanStack Table с сортировкой и поиском (T3.3, частично), проверка фона тёмной темы (T3.5), ADR-0009.
- Исправлено: после обновления страницы на защищённом маршруте пользователя выкидывало на вход (гидрация стора); широкая таблица давала горизонтальный скролл на mobile; у заголовков не было `scope="col"`.
- Проверено: `pnpm typecheck` в apps/web проходит; последний полный E2E 10/10 (phase2, phase2b, phase3, slice1; desktop 1280×800 и mobile 375×812).
- Открыто: нестабильный клик в phase2 на desktop (KNOWN_ISSUES, раздел Phase 3); T3.1 Radix/a11y, T3.4 Tiptap, виртуализация T3.3.
