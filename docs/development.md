# Local Development Guide

This guide covers everything beyond the short Quickstart in [README.md](../README.md): environment variables, Docker services, local email and file storage, testing tiers, and common commands.

## Prerequisites

- **Node.js** `>=22.12.0` (matches `engines.node` in [package.json](../package.json))
- **pnpm** `11.25.0`
- **Docker** with Docker Compose

## Services in `compose.yaml`

| Service         | Port(s)                        | Purpose                                                                          |
| --------------- | ------------------------------ | -------------------------------------------------------------------------------- |
| `postgres-dev`  | `5432`                         | Persistent local development PostgreSQL 16 database (`pgdata_dev` volume)        |
| `postgres-test` | `5433`                         | Ephemeral tmpfs PostgreSQL 16 database for API integration tests                 |
| `mailpit`       | `1025` (SMTP), `8025` (Web UI) | Local inbox to inspect verification, password-reset, and account-deletion emails |

Start dev services:

```bash
docker compose up -d postgres-dev mailpit --wait
```

Stop services (your dev database data stays in `pgdata_dev`):

```bash
docker compose down
```

## Environment Variables

Copy the per-app templates and see the root [`.env.example`](../.env.example) for the complete reference:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Key local-development toggles:

- **Database:** `DATABASE_URL` points to `postgres-dev` (`localhost:5432`) for dev, and `apps/api/.env.test` points to `postgres-test` (`localhost:5433`) for tests.
- **File storage:** `STORAGE_PROVIDER=local` stores files on disk under `STORAGE_LOCAL_PATH` (default `./uploads`) and serves HMAC-signed `PUT`/`GET /api/files/:key` URLs mirroring production S3/Backblaze B2 behavior.
- **Email:**
  - `EMAIL_PROVIDER=smtp` sends mail to Mailpit (view in browser at `http://localhost:8025`).
  - `EMAIL_PROVIDER=console` prints emails directly to the API terminal (zero-Docker option).
  - `EMAIL_PROVIDER=sink` (non-production only) captures emails in memory for Playwright E2E tests via `GET`/`DELETE /api/test-emails`.
  - Production uses `brevo` (or config-only swap `resend`); startup fails fast if `EMAIL_PROVIDER` is `console` or `sink` in production.

Whenever you add a new environment variable, declare it in [`turbo.json`](../turbo.json) so Turborepo passes it through and `turbo/no-undeclared-env-vars` stays green.

## Database Workflow

```bash
# Push schema changes quickly during local development
pnpm --filter @gibiverse/api db:push

# Seed universities, departments, courses, and sample verified accounts
pnpm --filter @gibiverse/api db:seed

# Generate a SQL migration when finalizing schema changes
pnpm --filter @gibiverse/api db:generate
```

Inspect generated SQL migrations before committing them. Never edit already-committed migrations in `apps/api/src/db/`.

## Testing Tiers

| Command                                   | What it runs                                                                                 |
| ----------------------------------------- | -------------------------------------------------------------------------------------------- |
| `pnpm test`                               | All workspace Vitest suites (`unit` + `integration`)                                         |
| `pnpm test:unit`                          | Pure unit tests (schemas, presentation helpers, domain helpers)                              |
| `pnpm test:integration`                   | jsdom/MSW frontend tests + API integration tests                                             |
| `pnpm --filter @gibiverse/api test:local` | Starts `postgres-test`, runs migrations, and executes API tests against `apps/api/.env.test` |
| `pnpm test:e2e`                           | Playwright end-to-end browser tests in `apps/e2e/`                                           |
| `pnpm test:coverage`                      | V8 coverage reports across workspaces                                                        |

Optional `postgres-test` helpers:

```bash
pnpm --filter @gibiverse/api db:test:start
pnpm --filter @gibiverse/api db:test:status
pnpm --filter @gibiverse/api db:test:stop
```

## Repo Hygiene & Pre-Commit Checks

The pre-commit hook runs automatically via `simple-git-hooks`:

```bash
pnpm turbo lint typecheck format:check
pnpm check-glossary
pnpm check-docs
```

- `pnpm check-glossary` verifies canonical vocabulary from [GLOSSARY.md](../GLOSSARY.md).
- `pnpm check-docs` checks relative Markdown links, rejects hardcoded local `file:///` links, and ensures `README.md` lists every workspace under `apps/*` and `packages/*`.
