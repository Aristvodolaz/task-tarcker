# Feature matrix (honest status)

Legend: **Verified** = automated tests pass and was exercised in the running app. **Built** = code exists, not yet verified end to end. **Not started**. **Blocked** = cannot verify in this environment (reason given).

| # | Requirement | Status | Evidence / blocker |
|---|---|---|---|
| 1 | Create workspace + owner account | Verified | API test `auth`; Playwright journey (desktop, mobile) |
| 2 | Sign in within a workspace; generic errors | Verified | API test `auth`; Playwright wrong-password test |
| 3 | Sign out | Verified | Playwright journey |
| 4 | Tenant isolation on projects/issues | Verified (API) | API test `tenant isolation` (cross-tenant 404s) |
| 5 | Cross-tenant assignee rejected | Verified (API) | API test `tenant isolation` |
| 6 | Membership revocation takes effect immediately | Verified (API) | API test `rejects tokens without a live membership` |
| 7 | Create and list projects with unique key | Verified | API tests; Playwright |
| 8 | Create, list, filter, update issues | Verified | API tests `projects and issues`; Playwright status change |
| 9 | Sequential per-project issue numbers | Verified | API test (parallel creates → 1,2,3) |
| 10 | Assign issue in UI (assignee picker on create and in the table) | Verified | Playwright phase2 (member assigns issue); API `assigneeId` cross-tenant check in slice1 tests |
| 10a | Member list (`GET /api/members`) and members page | Verified | API `members` tests; Playwright phase2 (member appears in roster) |
| 11 | Responsive layout 375px and 1280px | Verified (basic) | Playwright runs both viewports; no visual review |
| 12 | Dark mode | Verified (basic) | Playwright phase3: фон body меняется при смене темы; визуального ревью нет |
| 13 | Health endpoint with DB check | Verified | API test `health` |
| 14 | Invitations by one-time link (7-day expiry, hashed token, single use) | Verified | API `invitations` tests (hash-only storage, expiry, single use, existing account password, duplicate member); Playwright phase2 |
| 14a | Role enforcement on invite and invitation list (OWNER/ADMIN) | Verified (API + UI) | API test `lets only OWNER and ADMIN invite or list invitations`; members page hides invite form for MEMBER |
| 14b | Ограничение ролей: создание проекта только OWNER/ADMIN | Проверено | API `roles-comments-activity`: участник получает 403, администратор 201; Playwright phase2b |
| 14c | Смена роли и удаление участника по правилам ролей | Проверено | API: OWNER меняет роли и удаляет; ADMIN не трогает ADMIN/OWNER; нельзя менять себя; удалённый получает 401 и теряет назначения |
| 14d | Sending invitation emails | Blocked | No mail provider or sending domain configured (ADR-0007) |
| 15 | Password reset / email verification | Not started | Needs mail provider |
| 16 | Комментарии к задаче (добавить, список по порядку) | Проверено | API `roles-comments-activity` (порядок, пустой текст 400, чужой тенант 404); Playwright phase2b |
| 16a | Журнал активности задачи (создание и реальные изменения полей) | Проверено | API: без пустых записей, `changes = {status: {from, to}}`, чужой тенант 404; Playwright phase2b |
| 16b | Редактирование и удаление комментариев | Не начато | Осознанно не делаем: журнал должен оставаться неизменяемым (ADR-0008) |
| 16c | Сброс пароля и подтверждение e-mail (T2.5) | Заблокировано | Нужен почтовый провайдер и домен отправки |
| 17 | Notifications (BullMQ/Redis) | Not started | Needs Redis |
| 18 | Attachments (MinIO / S3) | Not started | Needs object storage |
| 19 | Kanban board with drag and drop | Verified (basic) | Playwright phase3 (desktop): перенос мышью через ручку с сохранением после перезагрузки; смена статуса через select. Откат при ошибке сервера не проверен автотестом; перенос с клавиатуры не реализован |
| 20 | Rich-text descriptions (Tiptap) | Not started | — |
| 21 | Full-text search | Verified | 2026-12-06, ADR-0014: `plainto_tsquery('russian')`, GIN `Issue_search_fts`; API-тест морфологии, короткой строки и ключа |
| 22 | OpenTelemetry tracing | Not started | — |
| 23 | Docker Compose stack | Built, unverified | File planned; Docker not available here |
| 24 | Testcontainers integration tests | Not started | Docker not available; local PostgreSQL used instead (ADR-0003) |
| 25 | k6 load tests | Not started | — |
| 26 | LDAP / Active Directory SSO | Blocked | No directory server or test accounts available |
| 27 | SAML / OIDC SSO | Blocked | No identity provider tenant available |
| 28 | Telegram notifications | Blocked | No bot token or chat (secrets not shared with tools) |
| 29 | Slack notifications | Blocked | No workspace app credentials |
| 30 | Microsoft Teams notifications | Blocked | No tenant/webhook |
| 31 | Сортировка и поиск в таблице задач | Verified | Playwright phase3: сортировка по заголовку (aria-sort, по возрастанию и убыванию), поиск по названию |
| 32 | Адаптивность: нет горизонтального скролла страницы на 375px | Verified (basic) | Playwright phase3 на Pixel 5; широкая таблица скроллится внутри своего блока |
| 33 | Русский интерфейс, ошибки и даты | Проверено для базовых сценариев | Повторный аудит a3f7299: базовые E2E и axe desktop/mobile проходят; полный основной набор 14/16, сбои R1-03 |
| 34 | Редактирование карточки (title/description/priority), ссылка по ключу | Verified | 2026-12-03: GET `/issues/by-key/:key` (свой/чужой/неизвестный); UI `/issues/KEY-N`, копирование, инвалидация списка; E2E r1-01 desktop/mobile и полный набор 16/16 |
| 35 | Срок задачи и просрочка (R1-03) | Verified | 46/46 API (граница дня, невалидный месяц, матрица статус × просрочка, фильтр, очистка); E2E r1-03 desktop/mobile, повтор 6/6; обновление isOverdue раз в минуту при видимой вкладке (ограничение: полночь видна с задержкой до минуты) |
| 36 | Продуктовый аудит относительно YouTrack | Повторно выполнен | Сверка 2f28a01/a3f7299; YOUTRACK_AUDIT.md, CLAUDE_BACKLOG.md, YOUTRACK_IMPLEMENTATION_PLAN.md |
| 37 | Ошибки загрузки и мутаций, повтор, сохранённый комментарий (R1-08) | Verified | 2026-12-06: кнопка «Повторить»; E2E w01 desktop/mobile (обрыв, 500, повтор загрузки, откат и повтор доски, сессия); полный набор 18/18 |
| 38 | Версия задачи и tenant в записи (R1-09, R1-10) | Verified | 2026-12-06, ADR-0013: два одновременных PATCH — один 200 и один 409; чужой id — 404; API 47/47; E2E 18/18. Браузерного теста конфликта нет |
| 39 | Серверный поиск и курсор (R1-04) | Verified | 2026-12-06, ADR-0014: GET `/issues`, страницы комментариев и истории; API 55/55; E2E 18/18 (сортировка, поиск, reload). Доска без страниц; 101 строка проверена только API |
| 40 | Очередь и сохранённые виды (R1-05, R2-03) | Verified | 2026-12-06, ADR-0015: пресеты из токена, личный/общий вид, проверка проекта при открытии; API 57/57; E2E 20/20 (reload пресета и вида, axe). Приватных проектов нет |
