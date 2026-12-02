# Architecture

Gibiverse is a TypeScript monorepo with a Next.js frontend (`@gibiverse/web`), a Hono HTTP API (`@gibiverse/api`), and shared packages (`@gibiverse/shared`, `@gibiverse/api-client`, `@gibiverse/ui`).

## End-to-End Request Lifecycle

1. **Browser & Next.js Proxy (`apps/web`)**:
   - All browser requests hit the single origin (`http://localhost:3000`).
   - `apps/web/next.config.ts` rewrites `/api/:path*` to the Hono API server (`API_URL`, default `http://localhost:8787`), keeping HTTP-only `SameSite=Lax` Better Auth session cookies on one origin without CORS.
   - Server Components forward incoming `cookie` headers when calling `@gibiverse/api-client` so authenticated **Student** sessions are preserved during dynamic SSR.
   - Client and Server Components use `@gibiverse/api-client` (built on Hono's `hc` RPC client) for end-to-end typed requests and responses.

2. **Hono Composition Root (`apps/api/src/app.ts`)**:
   - `createApp()` wires shared dependencies (Drizzle database instance, Better Auth, storage provider) and mounts thin route factories.
   - Requests pass through `requireAuth` middleware on protected endpoints to resolve the authenticated **Student**.
   - Routes validate input with `@hono/zod-validator` using schemas from `@gibiverse/shared/validation` and delegate to domain modules.

3. **Domain Modules (`apps/api/src/modules/`)**:
   - Each domain area (e.g., `course-materials/`, `qa/`, `voting/`) exports a factory function (e.g., `createQa(deps)`) that encapsulates business rules and database queries.
   - Shared query helpers (such as `studentVoteProjection` in `apps/api/src/lib/queries.ts`) ensure consistent joins and **Student** **Vote** projections across modules.

4. **Drizzle ORM & Storage (`apps/api/src/db/`, `apps/api/src/storage/`)**:
   - `apps/api/src/db/schema/` defines PostgreSQL tables for **University**, **Department**, **Course**, **Course Material**, **Question**, **Answer**, and **Vote**.
   - `apps/api/src/storage/` abstracts file persistence (local disk in development via `STORAGE_LOCAL_PATH`).

## How to Add a New Feature (Vertical-Slice Checklist)

1. **Domain & Terminology**:
   - Check `GLOSSARY.md` for canonical terms (**University**, **Department**, **Course**, **Course Material**, **Academic Period**, **Student**, **Q&A**, **Question**, **Answer**, **Accepted Answer**, **Vote**).
2. **Shared Contracts (`packages/shared`)**:
   - Add or update Zod schemas in `packages/shared/src/validation/` and canonical types in `packages/shared/src/types/`.
   - Export them from `packages/shared/src/validation/index.ts` or `packages/shared/src/types/index.ts` (consumed directly as live TypeScript without a build step).
3. **Database Schema (`apps/api/src/db/schema/`)**:
   - Update Drizzle tables and relations if persistence changes are needed.
   - Run `pnpm --filter @gibiverse/api db:push` during local prototyping, or `pnpm --filter @gibiverse/api db:generate` when finalizing migrations.
4. **API Domain Module & Route (`apps/api/src/modules/`, `apps/api/src/routes/`)**:
   - Implement business logic and Drizzle queries in a domain module factory under `apps/api/src/modules/`.
   - Mount a thin route in `apps/api/src/routes/` using `@hono/zod-validator` and wire it in `apps/api/src/app.ts`.
   - Write integration tests in `apps/api/test/` using `node:test` and `node:assert/strict`.
5. **Typed Client & UI (`packages/api-client`, `apps/web`, `packages/ui`)**:
   - Consume the new route via `@gibiverse/api-client` (types update automatically from `apps/api/src/app.ts`).
   - Build UI components using `@gibiverse/ui` (`@base-ui/react` with the `render` prop, never `asChild`).
   - Verify rendered views in a headless browser via `browser_eval` when changing UI.
6. **Verify**:
   - Run `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm check-glossary`, and `pnpm test`.
