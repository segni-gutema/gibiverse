# Extraction of @gibiverse/shared package for cross-workspace schemas

Date: 2026-11-18
Status: Accepted

## Context

Both `apps/api` (Hono) and `apps/web` (Next.js) need identical domain types, Zod validators, and shared utilities. Duplicating them across apps causes schema drift, while importing them from `apps/api` risks pulling server-only dependencies (Drizzle ORM, `pg`, Node.js built-ins) into the browser bundle.

## Decision

- Centralize domain schemas, Zod validators, canonical summary types, and shared utilities in `@gibiverse/shared` (`packages/shared`).
- Export `./types`, `./validation`, and `./utils` directly as live TypeScript source files (`./src/*/index.ts`) without requiring a separate build step.

## Consequences

- Request payload validation, response contracts, and domain types remain identical across `apps/api` and `apps/web` with zero duplication.
- `apps/web` can import `@gibiverse/shared` safely without bundling server-only dependencies.
- Edits to `packages/shared` are immediately visible to typechecking and dev servers without running a package build.
