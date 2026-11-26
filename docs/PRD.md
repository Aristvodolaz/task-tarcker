# Product requirements (working PRD)

## Problem
Teams need one place to track projects and work items with clear ownership, status and history, with each company's data kept strictly apart.

## Users
- **Workspace owner**: creates the workspace, invites people (planned), manages projects.
- **Member**: creates and updates issues in projects they can see.
- **Admin** (planned): manages membership and roles.

## Scope for the first release
| Area | Requirement | Priority |
|---|---|---|
| Accounts | Create workspace with owner; sign in with email/password within a workspace | Must |
| Isolation | No access to another workspace's data by any route | Must |
| Projects | Create and list projects with a unique key | Must |
| Issues | Create, list, view, update title/description/status/priority/assignee | Must |
| Issues | Per-project sequential number (KEY-n) | Must |
| Assignment | Assign to a member of the same workspace | Must |
| Views | Filter issues by status | Should |
| Accounts | Invite members, roles (OWNER/ADMIN/MEMBER) enforced for actions | Must (not built) |
| Accounts | Password reset, email verification | Must (not built) |
| Collaboration | Comments, activity history, notifications | Must (not built) |
| Attachments | Upload to S3-compatible storage | Should (not built) |
| Views | Board (drag and drop), rich-text descriptions, search | Should (not built) |
| SSO | LDAP/AD, SAML/OIDC | Later (blocked: no test directory) |
| Integrations | Telegram, Slack, Microsoft Teams notifications | Later (blocked: no accounts) |

## Non-functional targets
- Correctness and tenant isolation before features (see KNOWN_ISSUES for current gaps).
- Every API route rejects unauthenticated and cross-tenant access (tested).
- Responsive layout at 375px and 1280px wide (tested by Playwright).
- Performance and scale targets are not yet measured (k6 not run).

## Out of scope for now
Time tracking, billing, mobile native apps, on-premise installer.
