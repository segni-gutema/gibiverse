# `@gibiverse/api`

Backend API workspace for Gibiverse (Hono + Drizzle ORM + PostgreSQL + Better Auth).

## Development

```bash
pnpm --filter @gibiverse/api dev
```

The API server listens on `http://localhost:8787` by default.

## Local Test Database & API Test Suite

Local PostgreSQL containers are defined in the root `compose.yaml`:

- **`postgres-dev`** — `localhost:5432` with persistent `pgdata_dev` volume for local development (`db:dev:start`, `db:dev:stop`).
- **`postgres-test`** — `localhost:5433` with ephemeral `tmpfs` storage for API integration tests, configured in `apps/api/.env.test`:
  - `DATABASE_URL=postgresql://postgres:test@localhost:5433/gibiverse`
  - User / password / database: `postgres` / `test` / `gibiverse`

### Run Everything in One Command

Start `postgres-test` via Docker Compose, apply Drizzle migrations, and run the full API test suite:

```bash
pnpm --filter @gibiverse/api test:local
```

This overrides any dev `DATABASE_URL` in `apps/api/.env` with `apps/api/.env.test` for the test run.

### Managing the Local Test Database Separately

```bash
# Start the ephemeral PostgreSQL test container (port 5433)
pnpm --filter @gibiverse/api db:test:start

# Check the PostgreSQL test container status
pnpm --filter @gibiverse/api db:test:status

# Stop the PostgreSQL test container
pnpm --filter @gibiverse/api db:test:stop
```
