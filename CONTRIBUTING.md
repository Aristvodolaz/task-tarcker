# Contributing

## Setup
See [docs/HANDOFF.md](docs/HANDOFF.md).

## Workflow
- Branch from `main`. Keep changes small and vertical (one feature slice per change where possible).
- Commit messages follow Conventional Commits: `feat(issues): ...`, `fix(auth): ...`, `docs: ...`, `test(api): ...`, `chore: ...`.
- Before committing: typecheck, unit and integration tests, and E2E for UI changes. Failing or disabled tests are not acceptable to get a build green.
- New technical choices need an ADR in `docs/adr/`.
- Update `CHANGELOG.md`, `docs/FEATURE_MATRIX.md` and `docs/PROGRESS.md` when behaviour changes.

## Security rules
- Never commit `.env` or real secrets.
- Every new tenant-owned query must filter by `tenantId` and have a cross-tenant test.
- Validate every request body with Zod at the controller boundary.
