# Competitor research and feature comparison

**Status: compiled from general product knowledge, NOT verified against current vendor documentation in this session.** Re-check each row against the vendor's current pricing and feature pages before using it for a decision.

| Capability | YouTrack | Yandex Tracker | Linear | Jira | Plane | ClickUp | Asana | OpenProject | GitHub Projects |
|---|---|---|---|---|---|---|---|---|---|
| Self-hosted option | Yes | No (cloud) | No | Data Center | Yes | No | No | Yes | No |
| Workspace/tenant model | Yes | Org | Yes | Yes | Yes | Yes | Yes | Yes | Org |
| Custom workflows | Yes | Yes | Limited | Yes | Yes | Yes | Yes | Yes | Limited |
| Boards (kanban) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Keyboard-first UI | Yes | Partial | Yes | Partial | Partial | Partial | Partial | Partial | Partial |
| Sprints/cycles | Yes | Yes | Yes | Yes | Yes | Yes | Partial | Yes | Partial |
| Built-in docs/wiki | Yes | Partial | Partial | Confluence | Yes | Yes | Yes | Yes | No |
| SSO (SAML/OIDC/LDAP) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes |

## Takeaways used for scope
- Self-hosting and tenant isolation are a stated requirement, so Plane and OpenProject are the closest references for architecture.
- Keyboard-first and fast issue creation (Linear, YouTrack) are the UX bar for Phase 3.
- Enterprise SSO is common across all of them; it stays Later here.

## Проверенная сверка YouTrack — 2026-12-02

Текущий аудит YouTrack по официальным источникам и коду проекта: [YOUTRACK_AUDIT.md](YOUTRACK_AUDIT.md). Исправлено наличие встроенной базы знаний YouTrack. Остальные конкуренты и тарифы в таблице выше в этой сессии не проверялись. План реализации с чекбоксами: [CLAUDE_BACKLOG.md](CLAUDE_BACKLOG.md).
