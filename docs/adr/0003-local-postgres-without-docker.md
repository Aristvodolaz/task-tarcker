# ADR-0003: Local PostgreSQL via embedded-postgres when Docker is unavailable

- Status: Accepted for development and CI-less verification; production target unchanged (PostgreSQL 17 server)
- Date: 2026-11-26

## Context
The target workstation has no Docker, so the planned Compose stack and Testcontainers cannot run here. The integration tests must hit a real PostgreSQL, not mocks.

## Decision
`apps/api/scripts/local-postgres.mjs` starts a real PostgreSQL 17 server from the `embedded-postgres` npm package on `localhost:5544` (data in `apps/api/.pgdata`, git-ignored). Tests use database `komus_test`, dev uses `komus`. The test global setup applies migrations to `komus_test` only.

`docker-compose.yml` still describes PostgreSQL, Redis and MinIO for machines with Docker. It is not verified in this environment.

## Consequences
- Tests exercise real SQL, real constraints and real transactions.
- Testcontainers is not used yet. Add it when Docker is available in CI (see TASKS.md).
- Redis, BullMQ and MinIO are not running locally, so features depending on them are not started.
