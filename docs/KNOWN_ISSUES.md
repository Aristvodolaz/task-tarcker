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
- UI на английском языке (как во всём интерфейсе). Документы — на русском в новых разделах; старые документы частично на английском.
- Invitation links are bearer credentials. A forwarded link can be used by whoever receives it, until it is accepted or expires. Pending invitations cannot be revoked yet.
- No rate limit on invitation acceptance (password check on existing accounts).
- Issue updates are not recorded in any history table.
- Registration creates a new workspace only; there is no way to join an existing one yet.

## Product gaps
- No assignee picker in the UI (API accepts `assigneeId`).
- No rich text, attachments, notifications, full-text search.
- UI controls are hand-written, not Radix/shadcn; keyboard and screen-reader behaviour is not audited.
- Dark theme: проверен только фон body в E2E; визуального ревью нет.

## Phase 3 (открыто)
- **Нестабильный клик в E2E.** Сценарий `phase2-members-invitations` на desktop иногда зависает на клике «Add issue» до 60 с (в отдельных прогонах примерно 1 из 3). Trace обрывается на клике, ошибок в консоли нет. Причина не найдена. Флаги Chromium (`--disable-renderer-backgrounding` и др.) не помогли. Последний полный прогон 10/10. Расследовать до того, как считать E2E надёжным.
- **Доска: перенос только мышью и касанием.** Клавиатурного переноса нет; статус меняется через select на карточке.
- **Откат оптимистичного обновления** при ошибке сервера не покрыт автотестом (в проекте нет моков).
- **Radix/shadcn (T3.1) и Tiptap (T3.4)** не сделаны. Таблица не виртуализирована (T3.3).

## Testing gaps
- Playwright ran only on Chromium, at 1280×800 (desktop) and 375×812 (mobile). No Firefox or WebKit. No visual regression. No axe accessibility scan.
- No unit tests for pure helpers beyond what the integration suite covers.
- No load test (k6 not run).
- No CI pipeline yet; checks are run manually with `pnpm test` and `pnpm --filter @komus/web e2e`.

## Blocked external verifications
LDAP/AD, SAML/OIDC, Telegram, Slack, Microsoft Teams — no test accounts or infrastructure are available here. They stay **Blocked** in FEATURE_MATRIX.md and must not be marked as working until verified against a real directory or bot.
