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
| 10 | Assign issue in UI | Not started | API accepts `assigneeId`; no UI and no member list endpoint |
| 11 | Responsive layout 375px and 1280px | Verified (basic) | Playwright runs both viewports; no visual review |
| 12 | Dark mode | Built | CSS tokens exist; not verified in browser |
| 13 | Health endpoint with DB check | Verified | API test `health` |
| 14 | Invitations and role enforcement | Not started | — |
| 15 | Password reset / email verification | Not started | Needs mail provider |
| 16 | Comments, activity history | Not started | — |
| 17 | Notifications (BullMQ/Redis) | Not started | Needs Redis |
| 18 | Attachments (MinIO / S3) | Not started | Needs object storage |
| 19 | Kanban board with drag and drop | Not started | dnd-kit not yet added |
| 20 | Rich-text descriptions (Tiptap) | Not started | — |
| 21 | Full-text search | Not started | — |
| 22 | OpenTelemetry tracing | Not started | — |
| 23 | Docker Compose stack | Built, unverified | File planned; Docker not available here |
| 24 | Testcontainers integration tests | Not started | Docker not available; local PostgreSQL used instead (ADR-0003) |
| 25 | k6 load tests | Not started | — |
| 26 | LDAP / Active Directory SSO | Blocked | No directory server or test accounts available |
| 27 | SAML / OIDC SSO | Blocked | No identity provider tenant available |
| 28 | Telegram notifications | Blocked | No bot token or chat (secrets not shared with tools) |
| 29 | Slack notifications | Blocked | No workspace app credentials |
| 30 | Microsoft Teams notifications | Blocked | No tenant/webhook |
