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

## 2026-12-02 — Русский интерфейс и аудит YouTrack
- Переведены страницы входа, приглашений, проектов, задач, участников и доски; формы, валидация, ошибки API, роли, статусы, приоритеты, история, подписи доступности и сообщения dnd-kit. Добавлена русская 404-страница; lang=ru и даты ru-RU (ADR-0010).
- API-контракт и пользовательские данные не переведены. Сохранены предшествующие изменения зависимостей, теста axe и размера ручки перетаскивания.
- API typecheck и интеграционные тесты проходят вне песочницы (все три test suite). В песочнице PostgreSQL недоступна; локальная БД запущена штатным скриптом, для E2E установлен Chromium.
- Сборка web проходит. Финальный E2E: 11/12, все 10 функциональных сценариев desktop/mobile и desktop axe прошли; mobile axe выявил scrollable-region-focusable у таблицы участников. Ошибка записана в KNOWN_ISSUES, не исправлялась вне объёма перевода. Полный зелёный статус не заявляется. Предыдущий прогон использовал старый английский сервер; после его адресного перезапуска тесты выполнялись на новой сборке.
- Проведён аудит исходников и официальной документации YouTrack: YOUTRACK_AUDIT.md. Подготовлен CLAUDE_BACKLOG.md с приоритетами R1/R2/R3, чекбоксами, зависимостями и критериями приёмки. Новые возможности из плана не реализовывались.
- Обновлены ссылки в TASKS/HANDOFF, FEATURE_MATRIX и найденные пробелы в KNOWN_ISSUES. Основной приоритет — полноценная карточка задачи, личная очередь, сроки, поиск, файлы и уведомления.

## 2026-12-02 — R1-01: карточка задачи
- Сделано: на странице задачи выводится описание; кнопка «Изменить задачу» открывает форму название/описание/приоритет с валидацией; «Отмена» возвращает сохранённые значения; ключ задачи показывается как `KEY-номер`. API-контракт не менялся.
- Исправлено: mobile axe `scrollable-region-focusable` у таблиц участников и проектов (role=region, tabIndex=0). Закрывает A03.
- Проверено: API typecheck и все тесты API (включая 2 новых теста карточки: сохранение и журнал, отказ от пустого названия); web typecheck и build; E2E 14/14 (desktop и mobile, включая `r1-01-issue-card.spec.ts` и axe).
- Ограничения: описание пока plain text (R1-02); конкурентное редактирование не защищено (R1-09); flaky-клик на desktop не расследован в этом шаге.

## 2026-12-02 — R1-03: срок задачи (в работе, E2E не зелёный)
- Сделано: поле `Issue.dueDate` (DATE, миграция `r1_03_due_date`); установка и очистка срока через API и форму карточки; `isOverdue` вычисляет сервер; фильтр `?overdue=true` (незакрытые задачи со сроком раньше сегодня); колонка «Срок» и чекбокс «Только просроченные» в списке; ADR-0011 (календарная дата, пояс Europe/Moscow).
- Проверено: API typecheck и 43/43 тестов (включая unit-тесты границы дня и e2e фильтра, установки и очистки срока); web typecheck; сборка API и web.
- Не проверено: E2E `r1-03-due-date.spec.ts` не прошёл в полном прогоне (desktop и mobile): клик на чекбокс и на «Добавить задачу» не завершается за 60 с. Тот же флейк, что в KNOWN_ISSUES. Пока R1-03 не отмечен выполненным в CLAUDE_BACKLOG.md.

## 2026-12-02 — Повторный аудит работы Claude после a3f7299
- Проверены коммиты 2f28a01 и a3f7299, модели, DTO/service, формы, кеши, тесты. Код приложения не изменялся; незакоммиченный apps/web/e2e/diag-click.spec.ts не изменялся и не включён в коммит.
- Повторная проверка: API typecheck проходит; API/unit 43/43 (4 файла); web build проходит; `pnpm --filter @komus/web e2e --grep-invert diag`: 14/16. Исключён только незакоммиченный диагностический набор с перехватом ошибок; все 16 штатных acceptance-сценариев запускались. Оба R1-03 зависают на r1-03-due-date.spec.ts:51, включение «Только просроченные». Карточка R1-01 и axe проходят на desktop/mobile.
- Прямым вызовом скомпилированного isValidDay воспроизведён RangeError на 2026-13-01, 2026-00-10, 2026-12-32. По построению where подтверждено затирание status при overdue=true. Эти случаи существующими 43 тестами не покрыты.
- Чекбоксы: сохранены выполненные редактирование карточки/доступность/основа сроков; родитель R1-01 уточнён до частичного (нет ссылки по ключу), R1-03 оставлен открытым. A04 закрыт этим аудитом после синхронизации PRD/TASKS/HANDOFF/KNOWN_ISSUES/FEATURE_MATRIX. Исторические результаты Claude выше не переписаны.
- Добавлен YOUTRACK_IMPLEMENTATION_PLAN.md: C01/C02, 18 рабочих блоков W01–W18, модели/контракты/UX, миграции, зависимости, отрицательные тесты и ворота G1–G4. Схемы и маршруты в плане — предложения, не реализованные API. Исправлены устаревшие утверждения и дублирующий номер в FEATURE_MATRIX.
- Ближайшая очередь Claude: C02 → остаток C01 → W01/W02 → поиск W03 → личная очередь W04; безопасность, CI и восстановление обязательны до реальных данных.

## 2026-12-02 — исправлен зависающий клик (desktop) и дефекты C02
- Причина зависания: на странице проекта `data: issues.data ?? []` давал новый массив при каждом рендере. После переключения «Только просроченные» (и клавиши Space) рендерер входил в длинный цикл рендера; при остановке отладчиком в стеке были функции React reconciler. Исправлено константой `NO_ISSUES`. Механизм внутри TanStack Table не выяснен.
- Исправлено в том же шаге: пустое состояние фильтра показывает «По вашему запросу задачи не найдены», а не «пока нет»; `isValidDay` не бросает исключение на несуществующих датах (месяц 13, день 32); `status` и `overdue` складываются через AND, раньше второй spread перезаписывал статус.
- Проверено: API 46/46 (новые: матрица статус × просрочка, 400 на невалидной дате, unit на несуществующие даты); web typecheck и build; E2E 16/16 на desktop и mobile; повтор набора 32/32 без флейков. Временный диагностический спек удалён.
- Закрыто из C02 в следующем шаге: список и карточка обновляют `isOverdue` раз в минуту при видимой вкладке и при возврате во вкладку (`OVERDUE_REFRESH`, `lib/issues.ts`); ошибка `Invalid date` переводится на границе веба («Укажите существующую дату», `lib/api.ts`).
- Ограничение: смена дня в полночь проверена только логикой (unit `apps/api/src/issues/due-date.spec.ts`), без теста на переход дня; флаг становится виден не позже чем через минуту.

## 2026-12-02 — C02 завершён: refresh просрочки, перевод dueDate, E2E reload и отмена
- Сделано: `OVERDUE_REFRESH` (60 с и обновление при возврате во вкладку) на списке проекта и карточке задачи; перевод `dueDate` (`FIELD_LABELS`, `Invalid date`); E2E `r1-03-due-date.spec.ts` проверяет, что срок переживает reload, отмена редактирования не меняет срок.
- Проверено: API 46/46; E2E 16/16 (полный прогон); повтор `r1-03-due-date.spec.ts` ×3 на desktop и mobile — 6/6.
- Открыто: переход дня в полночь без теста на смену дня; доска не показывает сроки (сознательно не добавлено); R1-02 и далее по `YOUTRACK_IMPLEMENTATION_PLAN.md`.
- Решение: `R1-03` и `C-04` отмечены `[x]` в CLAUDE_BACKLOG.md; ADR-0011 не менялся.
