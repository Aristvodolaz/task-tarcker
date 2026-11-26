# Agent guide

Same rules as `CLAUDE.md`. In short:

1. Scope: change only what the task names. Log out-of-scope findings in `docs/KNOWN_ISSUES.md`.
2. Tenant isolation is non-negotiable: filter by `tenantId` from the token; return 404 for foreign ids.
3. Verify before reporting: `pnpm --filter @komus/api typecheck && pnpm --filter @komus/api test`, and for UI changes `pnpm --filter @komus/web build && pnpm --filter @komus/web e2e`.
4. Run the API with `node dist/main.js`, not `tsx`.
5. Record decisions in `docs/adr/`, status in `docs/FEATURE_MATRIX.md`, and progress in `docs/PROGRESS.md`.
6. Never print secrets. `.env` files are git-ignored; `.env.example` holds placeholders only.
