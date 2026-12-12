# Gibiverse

Academic course material-sharing and Q&A platform for university students.

## Workspaces

- `apps/web` (`@gibiverse/web`) — Next.js App Router frontend, Better Auth session proxy, and UI pages.
- `apps/api` (`@gibiverse/api`) — Hono HTTP API, Better Auth server, domain modules, Drizzle ORM schema, and storage.
- `packages/shared` (`@gibiverse/shared`) — Live-TypeScript domain types, Zod validators, and shared utilities.
- `packages/api-client` (`@gibiverse/api-client`) — Typed Hono `hc` RPC client consumed by `@gibiverse/web`.
- `packages/ui` (`@gibiverse/ui`) — Shared shadcn (`base-nova` / `@base-ui/react`) UI components.
- `packages/eslint-config` (`@gibiverse/eslint-config`) — Shared ESLint configuration.
- `packages/typescript-config` (`@gibiverse/typescript-config`) — Shared `tsconfig` bases.

## Prerequisites

- **Node.js** `>=20.9.0`
- **pnpm** `11.25.0`
- **Docker** (with Docker Compose for local dev and test PostgreSQL containers)

## Local Setup

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Copy environment templates for each app:

   ```bash
   cp apps/api/.env.example apps/api/.env
   cp apps/web/.env.example apps/web/.env
   ```

   See the root `.env.example` for a full reference of all variables.

3. Start the local development PostgreSQL container (`postgres-dev` on port `5432` with persistent `pgdata_dev` volume):

   ```bash
   docker compose up -d postgres-dev --wait
   ```

4. Push the Drizzle schema and seed the database:

   ```bash
   pnpm --filter @gibiverse/api db:push
   pnpm --filter @gibiverse/api db:seed
   ```

5. Start the development servers (Next.js on `http://localhost:3000`, Hono API on `http://localhost:8787`):

   ```bash
   pnpm dev
   ```

## Verification & Testing

Run checks across all workspaces:

```bash
pnpm lint
pnpm typecheck
pnpm format:check
pnpm check-glossary
```

Run tests:

```bash
# All workspace tests
pnpm test

# API tests against the ephemeral Docker PostgreSQL test container (port 5433)
# Automatically starts `postgres-test`, runs Drizzle migrations, and executes tests using `apps/api/.env.test`
pnpm --filter @gibiverse/api test:local

# Optional: manage the test container directly
pnpm --filter @gibiverse/api db:test:start
pnpm --filter @gibiverse/api db:test:status
pnpm --filter @gibiverse/api db:test:stop
```

## Documentation

- [Architecture & Vertical-Slice Guide](docs/architecture.md)
- [Domain Glossary](GLOSSARY.md)
- [Architecture Decision Records](docs/adr/)
- [Coding Standards](docs/code-standards.md)
