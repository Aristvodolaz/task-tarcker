# Changelog

## [Unreleased]
### Added
- Members list and members page.
- Invitations by one-time link (7-day expiry, hashed token), accept page for new and existing accounts (ADR-0007).
- OWNER/ADMIN required to invite or list invitations.
- Assignee picker on issue creation and in the issue table.
- Смена роли участника и удаление участника (ADR-0008); очистка назначений при удалении.
- Создание проекта только для OWNER и ADMIN.
- Комментарии к задаче и журнал активности задачи; страница задачи `/issues/[id]`.
- Доска задач `/projects/[id]/board` (dnd-kit): перенос карточек между колонками, откат при ошибке сервера (ADR-0009).
- Таблица задач на TanStack Table: сортировка по заголовкам и поиск по названию.
### Fixed
- Обновление страницы на защищённом маршруте не выкидывает на вход.
- Широкая таблица не даёт горизонтального скролла всей страницы на телефоне.
- UX доски: название проекта в заголовке, подсказка в пустых колонках, крупная ручка перетаскивания (44 px), поле поиска с понятным placeholder.
- Переделан дизайн всего приложения: новые токены (нейтральная палитра, бирюзовый акцент, светлая и тёмная темы), единые кнопки, поля, бейджи, иконки SVG, оболочка с навигацией и аватаром, новые страницы входа, приглашения, списка, доски, задачи и участников. Поведение и E2E-селекторы сохранены.

## [0.1.0] — 2026-11-26
### Added
- Monorepo (pnpm workspaces): `apps/api` (NestJS 11, Prisma 6, PostgreSQL) and `apps/web` (Next.js 15).
- Workspace registration, email/password sign-in, JWT access tokens, membership guard.
- Projects: create and list, unique key per workspace.
- Issues: create, list with status filter, view, update; per-project sequential numbers; assignee validated against the workspace.
- Health endpoint with database check.
- Web pages: sign in / create workspace, projects, project issues, status change, sign out.
- Documentation set: PRD, architecture, ERD, ADRs 0001–0006, feature matrix, task plan, known issues.

### Known gaps
See `docs/KNOWN_ISSUES.md`.
