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
- Role is enforced only for invitation actions (ADR-0007). Every member can still create projects and issues, change any issue, and assign anyone. Role changes and member removal do not exist yet.
- Invitation links are bearer credentials. A forwarded link can be used by whoever receives it, until it is accepted or expires. Pending invitations cannot be revoked yet.
- No rate limit on invitation acceptance (password check on existing accounts).
- Issue updates are not recorded in any history table.
- Registration creates a new workspace only; there is no way to join an existing one yet.

## Product gaps
- No assignee picker in the UI (API accepts `assigneeId`).
- No board view, rich text, search, comments, attachments, notifications.
- UI controls are hand-written, not Radix/shadcn; keyboard and screen-reader behaviour is not audited.
- Dark theme exists in CSS only; not verified visually.

## Testing gaps
- Playwright ran only on Chromium, at 1280×800 (desktop) and 375×812 (mobile). No Firefox or WebKit. No visual regression. No axe accessibility scan.
- No unit tests for pure helpers beyond what the integration suite covers.
- No load test (k6 not run).
- No CI pipeline yet; checks are run manually with `pnpm test` and `pnpm --filter @komus/web e2e`.

## Blocked external verifications
LDAP/AD, SAML/OIDC, Telegram, Slack, Microsoft Teams — no test accounts or infrastructure are available here. They stay **Blocked** in FEATURE_MATRIX.md and must not be marked as working until verified against a real directory or bot.
