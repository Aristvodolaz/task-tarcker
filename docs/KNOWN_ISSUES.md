# Known issues and limits

## Environment
- **No Docker on this machine.** `docker-compose.yml` is not verified. Integration tests use a local PostgreSQL 17 started by `apps/api/scripts/local-postgres.mjs` (ADR-0003). Redis and MinIO are not running, so nothing depends on them yet.
- **Runtime:** the API must run from compiled output (`tsc` → `node dist/main.js`). `tsx` (esbuild) does not emit decorator metadata that NestJS DI needs and breaks injection at runtime. Tests use SWC and are unaffected.

## Security (open)
- **Access token in `localStorage`** (web). Any XSS can read it. Planned: httpOnly `SameSite=Strict` cookie plus CSRF token, ADR needed.
- **No rate limiting on `/auth/login` or `/auth/register`.** Brute force is possible. Planned in Phase 8.
- **No password reset, email verification, or lockout.**
- **Token revocation is per membership only.** No logout-everywhere; tokens live 8 hours.
- **No CSP or security headers configured** on Next.js or the API (helmet not added yet).
- Tenant isolation is enforced in application code only; PostgreSQL RLS is not yet in place (ADR-0005).

## Correctness (open)
- `issues.service.create` checks the project before the transaction; a project deleted in between would fail with a database error rather than 404. No project delete exists yet, so this cannot occur today.
- Роли проверяются на приглашениях (ADR-0007), создании проекта, смене роли и удалении участника (ADR-0008). Любой участник может создавать и менять задачи и назначать исполнителей — это принятое правило, а не пробел.
- **Наблюдение:** браузер помечает ответ `DELETE /api/members/:id` как `ERR_ABORTED`, хотя сервер вернул 204 и интерфейс обновился. Причина не выяснена. Тест ждёт ответ и проверяет 204; фильтр в `e2e/helpers.ts` исключает такой обрыв только для DELETE. Расследовать при следующем изменении сетевого слоя.
- Invitation links are bearer credentials. A forwarded link can be used by whoever receives it, until it is accepted or expires. Pending invitations cannot be revoked yet.
- No rate limit on invitation acceptance (password check on existing accounts).

## Product gaps
- No rich text, attachments, notifications, full-text search.
- UI controls are hand-written, not Radix/shadcn. Axe проходит на основных экранах desktop/mobile; полноценная проверка клавиатуры и скринридера остаётся открытой (R2-11).
- Dark theme: проверен только фон body в E2E; визуального ревью нет.

## Phase 3 (открыто)
- **Нестабильный клик в E2E — исправлено 2026-12-02.** Вероятно, это тот же дефект, что в записи про R1-03 выше (нестабильная ссылка пустого массива в таблице проектов), но на phase2 это не воспроизводили отдельно. Флаги Chromium не были причиной; их откат выполнен ранее. Если клик на phase2 снова зависнет, проверять сначала эту ссылку. Диагностический спек удалён, в приёмке он не участвовал.
- **Доска: перенос только мышью и касанием.** Клавиатурного переноса нет; статус меняется через select на карточке.
- **Откат оптимистичного обновления** при ошибке сервера не покрыт автотестом (в проекте нет моков).
- **Radix/shadcn (T3.1) и Tiptap (T3.4)** не сделаны. Таблица не виртуализирована (T3.3).

## Testing gaps
- Playwright ran only on Chromium, at 1280×800 (desktop) and 375×812 (mobile). No Firefox or WebKit. No visual regression. Axe desktop/mobile проходят; это не полный ручной аудит доступности.
- Добавлены unit-тесты due-date (4); крайние случаи несуществующего месяца/дня пока не покрыты.
- No load test (k6 not run).
- No CI pipeline yet; checks are run manually with `pnpm test` and `pnpm --filter @komus/web e2e`.

## Blocked external verifications
LDAP/AD, SAML/OIDC, Telegram, Slack, Microsoft Teams — no test accounts or infrastructure are available here. They stay **Blocked** in FEATURE_MATRIX.md and must not be marked as working until verified against a real directory or bot.

## Аудит 2026-12-02

- Списки задач, комментариев и истории не ограничены пагинацией (R1-04). **Закрыто 2026-12-06:** GET `/issues` и страницы комментариев/истории. Доска по-прежнему запрашивает все задачи проекта.
- Снимок для истории обновления читается до транзакции; конкурентные изменения не защищены версией (R1-09). **Закрыто 2026-12-06:** `expectedVersion` и `updateMany` по версии в той же транзакции, что журнал.
- Некоторые update используют только id после предварительной tenant-проверки; прямой обход не доказан, но правило tenantId в каждом запросе не соблюдено (R1-10). **Закрыто 2026-12-06:** update задачи и счётчик проекта включают tenantId.
- Нет UI-обработки ряда ошибок комментариев/истории/назначения (R1-08). **Закрыто 2026-12-06:** ошибка и кнопка «Повторить».
- Подробности и критерии исправлений: [YOUTRACK_AUDIT.md](YOUTRACK_AUDIT.md), [CLAUDE_BACKLOG.md](CLAUDE_BACKLOG.md).

- Playwright использует reuseExistingServer=true: старый Next.js на 3000 может показывать предыдущую сборку даже после next build. В текущем прогоне обнаружен английский интерфейс; перед повтором перезапущен только подтверждённый Next.js-процесс этого проекта. Для CI нужен управляемый свежий сервер (R1-13).

- **Mobile axe, 2026-12-02:** таблица участников (`apps/web/app/members/page.tsx`, контейнер `.overflow-x-auto`) не имеет клавиатурного доступа к прокрутке: `scrollable-region-focusable`, serious. Финальный E2E 11/12; функциональные сценарии проходят. Исправлено 2026-12-02: контейнеры таблиц получили role=region, aria-label и tabIndex=0; mobile axe проходит. Полная доступность остаётся в R2-11.

- **Клик на desktop, 2026-12-02 (R1-03) — исправлено.** Причина: на странице проекта `useReactTable({ data: issues.data ?? [] })` создавал новый пустой массив при каждом рендере, пока список грузился. После клика по чекбоксу «Только просроченные» (и по клавише Space) рендерер уходил в длинный цикл рендера React: `Debugger.pause` во время зависания показал JS-стек reconciler, а не нативный блок. Клик мышью, клавиатура и `mouse.up` висели, `el.click()` из JS — нет, поэтому долго искали не там. Исправление: константа `NO_ISSUES` вместо `?? []`. После исправления: E2E 16/16 и повтор 32/32 без флейков. Точный механизм внутри TanStack Table не выяснен; подтверждено только устранение зависания этой ссылкой.

## Повторное ревью Claude — a3f7299, 2026-12-02

- **P1 / C02: невалидные даты.** due-date.ts:10 вызывает RangeError для 2026-13-01, 2026-00-10, 2026-12-32. Воспроизведено прямым вызовом скомпилированного модуля. Проверять валидность до toISOString и добавить POST/PATCH проверки ожидаемого 400.
- **P1 / C02: пересечение фильтров.** IssuesService.list перезаписывает status условием not DONE при overdue=true. Запрос DONE+overdue не должен возвращать открытые задачи, TODO+overdue — задачи IN_PROGRESS. Исправить пересечение и добавить матричный API-тест.
- **R1-03 повторно не принят:** текущий E2E 14/16; desktop/mobile зависают на checkbox.check «Только просроченные» (r1-03:51). Причина не доказана; проверить стабильность ссылки data в TanStack при смене queryKey. Диагностический тест не считать приёмкой.
- **P2 / C02:** r1-03 после закрытия задачи ожидает текст поиска вместо существующего пустого состояния фильтра. Этот участок не достигнут в текущем прогоне из-за зависания, но расхождение подтверждено кодом.
- **P2 / C01:** ключ KEY-number — обычный текст, нет перехода/ссылки по ключу; при сохранении карточки не инвалидируются кеши issues/board; «Отмена» доступна во время отправленного save и не отменяет серверную запись. Уточнить UX и покрыть сценариями. **Закрыто 2026-12-03:** `/issues/KEY-N`, `invalidateIssueViews`, «Отмена» disabled во время save.
- **Срок после полуночи:** isOverdue меняется только при новом запросе; фонового обновления на границе дня нет, refetchOnWindowFocus выключен. Требуется определённая политика актуализации.

Выполненные пункты: plain-text карточка и прокрутка таблиц исправлены в 2f28a01, подтверждены текущими E2E/axe desktop/mobile. Детальные исправления и последующая реализация: YOUTRACK_IMPLEMENTATION_PLAN.md.
