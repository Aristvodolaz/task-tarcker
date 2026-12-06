# Task plan (vertical slices)

Each slice ends with working, tested software. Dependencies are listed; acceptance criteria are what the Playwright and API tests must prove.

## Phase 0 — Discovery
- [x] T0.1 Competitor comparison (`docs/COMPETITOR_RESEARCH.md`) — *not web-verified; re-check before decisions*
- [x] T0.2 Working PRD (`docs/PRD.md`)
- [x] T0.3 Architecture and ERD (`docs/ARCHITECTURE.md`, `docs/ERD.md`)
- [x] T0.4 ADRs 0001–0006 (`docs/adr/`)
- [x] T0.5 Feature matrix (`docs/FEATURE_MATRIX.md`)
- [ ] T0.6 User stories with acceptance criteria per epic (partly captured in PRD; full set not written)

## Phase 1 — Foundation (this release)
- [x] T1.1 pnpm monorepo, TypeScript strict, Prisma schema, first migration — *deps: none*
- [x] T1.2 Local real PostgreSQL 17 (no Docker) — *deps: T1.1* (ADR-0003)
- [x] T1.3 API health endpoint with DB check — *acceptance: 200 with DB up* ✔ test `health`
- [x] T1.4 Workspace registration, login, JWT, membership guard — *acceptance: ✔ tests `auth`, `tenant isolation`*
- [x] T1.5 Projects create/list/get — *acceptance: ✔ tests*
- [x] T1.6 Issues create/list/get/update with status filter and sequential numbers — *acceptance: ✔ tests*
- [x] T1.7 Web: login/register, projects, project issues, status change, sign out — *acceptance: ✔ Playwright desktop + mobile*
- [ ] T1.8 Docker Compose stack (PostgreSQL, Redis, MinIO) — *built file pending; unverified*
- [ ] T1.9 CI pipeline (lint, typecheck, unit, integration, e2e) — *not configured*

## Phase 2 — Collaboration core
- [x] T2.1 Member list endpoint and assignee picker in UI — *acceptance: ✔ API `members`, ✔ Playwright phase2*
- [x] T2.2 Invitations by one-time link; OWNER/ADMIN gate on invite actions — *acceptance: ✔ API `invitations`, ✔ Playwright phase2. Email delivery blocked on a mail provider (ADR-0007)*
- [x] T2.2b Ограничение ролей на создание проекта, смена роли, удаление участника — *приёмка: ✔ API `roles-comments-activity`, ✔ Playwright phase2b (ADR-0008)*
- [x] T2.3 Комментарии к задаче с проверкой тенанта — *приёмка: ✔ API, ✔ Playwright phase2b*
- [x] T2.4 Журнал активности задачи (только добавление) — *приёмка: ✔ API, ✔ Playwright phase2b*
- [ ] T2.5 Сброс пароля и подтверждение e-mail — *заблокировано: нужен почтовый провайдер*

## Phase 3 — Views and UX
- [ ] T3.1 Adopt Radix/shadcn primitives; keyboard navigation; a11y audit (axe) — *deps: ADR-0006 revision*
- [x] T3.2 Kanban board with dnd-kit; optimistic status moves with rollback — *deps: T1.6*. Сделано: доска, оптимистичный перенос, откат в коде; откат не покрыт автотестом (ADR-0009).
- [ ] T3.3 TanStack Table for issue list, virtualization for >500 rows — *deps: T1.6*. Таблица, серверные сортировка, поиск и курсор сделаны (ADR-0014). Виртуализация не сделана: её решают по замерам, не вместо страниц.
- [ ] T3.4 Tiptap rich-text descriptions with sanitisation — *deps: T1.6*
- [x] T3.5 Dark theme verified in browser — *deps: none*. Проверен фон body при смене темы (E2E); визуального ревью нет.

## Phase 4 — Integrations and async
- [ ] T4.1 Redis + BullMQ worker process; notification fan-out — *deps: T1.8*
- [ ] T4.2 Attachments on MinIO (presigned upload, size and type checks) — *deps: T1.8*
- [ ] T4.3 Full-text search over issues — *deps: T1.6*

## Phase 5 — Enterprise identity
- [ ] T5.1 OIDC / SAML login — *blocked: needs an IdP tenant*
- [ ] T5.2 LDAP/AD login — *blocked: needs a directory server*

## Phase 6 — Messaging integrations
- [ ] T6.1 Telegram, T6.2 Slack, T6.3 Microsoft Teams — *blocked: needs bot/app credentials supplied by the owner*

## Phase 7 — Observability and performance
- [ ] T7.1 OpenTelemetry traces and metrics export — *deps: T1.3*
- [ ] T7.2 k6 load scenarios with thresholds — *deps: Phase 3 views*
- [ ] T7.3 Testcontainers for CI integration tests — *deps: Docker in CI*

## Phase 8 — Production readiness
- [ ] T8.1 Security review (OWASP ASVS L2 checklist), rate limiting on auth, secrets handling
- [ ] T8.2 Backups, migrations rollback plan, runbook
- [ ] T8.3 Final audit and FEATURE_MATRIX sign-off

## Актуальный продуктовый план после аудита YouTrack (2026-12-02)

Приоритетный список для Claude с чекбоксами, зависимостями и приёмкой: [CLAUDE_BACKLOG.md](CLAUDE_BACKLOG.md). Обоснование и сверка с кодом: [YOUTRACK_AUDIT.md](YOUTRACK_AUDIT.md). Старые фазы выше сохранены как история плана; новые пункты не означают выполненную реализацию.

### Сверка после Claude, 2026-12-02

- [x] Редактирование plain-text карточки, описание и отображение ключа (`2f28a01`).
- [x] Исправление прокрутки таблиц с клавиатуры (`2f28a01`); это не закрывает весь T3.1.
- [x] R1-01 целиком: переход и ссылка по ключу `/issues/KEY-N` (2026-12-03).
- [ ] R1-03 целиком: есть модель/API/UI, но найдены дефекты валидации дат и сочетания фильтров; E2E требует завершения.
- [x] Повторная сверка документов A04; детализация исполнения: [YOUTRACK_IMPLEMENTATION_PLAN.md](YOUTRACK_IMPLEMENTATION_PLAN.md).
