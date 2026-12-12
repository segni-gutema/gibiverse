# Architecture

Gibiverse is a TypeScript monorepo with a Next.js frontend (`@gibiverse/web`), a Hono HTTP API (`@gibiverse/api`), and shared workspace packages (`@gibiverse/shared`, `@gibiverse/api-client`, `@gibiverse/ui`, `@gibiverse/eslint-config`, `@gibiverse/typescript-config`, `@gibiverse/vitest-config`).

## Tech Stack

| Layer                   | Technology                                               | Role                                                                                                                                                                                                                                                   |
| ----------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Monorepo & Tooling      | `pnpm` + Turborepo                                       | Workspace management, task orchestration (`lint`, `typecheck`, `format:check`, `test`, `test:unit`, `test:integration`, `test:e2e`, `test:coverage`), and pre-commit hooks (`simple-git-hooks`).                                                       |
| Frontend                | Next.js App Router (`apps/web`)                          | Dynamic SSR (`force-dynamic`), client interactivity, `/api/*` rewrite proxy, and route-level auth redirects (`proxy.ts`).                                                                                                                              |
| UI Components & Styling | `@gibiverse/ui` (`@base-ui/react` + Tailwind CSS)        | Shared design tokens (OKLCH CSS variables) and accessible UI primitives using Base UI's `render` prop.                                                                                                                                                 |
| API Server              | Hono + `@hono/node-server` (`apps/api`)                  | HTTP routing, `@hono/zod-validator` request validation, auth middleware, and domain module composition (`src/app.ts`).                                                                                                                                 |
| Typed API Client        | `@gibiverse/api-client` (`hono/client` `hc`)             | End-to-end typed RPC client generated from `apps/api`'s `AppType` without codegen.                                                                                                                                                                     |
| Shared Contracts        | `@gibiverse/shared` (TypeScript + Zod)                   | Canonical domain types, constants, and Zod validation schemas exported as live TypeScript.                                                                                                                                                             |
| Database & ORM          | PostgreSQL + Drizzle ORM (`drizzle-orm` / `drizzle-kit`) | Relational persistence, schema definitions (`apps/api/src/db/schema/`), transactions, and SQL migrations.                                                                                                                                              |
| Authentication          | Better Auth (`better-auth`)                              | Email/password and Google OAuth sign-up/sign-in, HTTP-only session cookies, and auth tables mounted at `/api/auth/*`.                                                                                                                                  |
| File Storage            | `LocalStorage` (`apps/api/src/storage/local.ts`)         | Persists uploaded Course Material files on local disk (`STORAGE_LOCAL_PATH`, default `./uploads`).                                                                                                                                                     |
| Testing                 | Vitest + MSW + Testing Library + Playwright              | Unit tests, jsdom component and MSW-mocked frontend integration tests (`apps/web/test/`), real-PostgreSQL API integration tests (`apps/api/test/`) backed by Docker Compose (`postgres-dev` / `postgres-test`), and end-to-end browser tests (`e2e/`). |

## System Boundaries

| Folder                    | Owns                                                                                                                                                   | Must Not Own                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `apps/web/`               | Next.js App Router pages, client components, `proxy.ts` route redirects, `next.config.ts` `/api/*` rewrite, and `getServerClient()` cookie forwarding. | Direct database access (`drizzle-orm`), direct filesystem storage reads, or duplicate Zod schemas.    |
| `apps/api/src/routes/`    | Thin Hono route handlers, `@hono/zod-validator` input parsing, auth middleware attachment, and HTTP status mapping.                                    | Raw SQL/Drizzle queries or business rules (delegated to `src/modules/`).                              |
| `apps/api/src/modules/`   | Domain factories (`academic`, `course-materials`, `qa`, `overview`, `search`, `voting`) containing business rules, transactions, and Drizzle queries.  | Hono `Context` objects or HTTP request/response formatting.                                           |
| `apps/api/src/db/`        | Drizzle client (`index.ts`), PostgreSQL table schemas (`schema/`), and seed script (`seed.ts`).                                                        | HTTP routing or UI presentation logic.                                                                |
| `apps/api/src/storage/`   | `StorageProvider` interface and disk persistence (`LocalStorage`).                                                                                     | Database queries or request validation.                                                               |
| `packages/shared/`        | Pure TypeScript types, constants (e.g., `MAX_FILE_SIZE_BYTES`, `ALLOWED_EXTENSIONS`), utilities, and Zod schemas.                                      | Server-only dependencies (`drizzle-orm`, `node:fs`, `better-auth`), React components, or build steps. |
| `packages/api-client/`    | Typed Hono `hc` client factory (`createApiClient`) typed against `@gibiverse/api`.                                                                     | Business logic or UI state.                                                                           |
| `packages/ui/`            | Reusable Base UI primitives (`@base-ui/react`), `globals.css` theme tokens, and `cn` utilities.                                                        | App-specific API calls or Next.js App Router pages.                                                   |
| `packages/vitest-config/` | Shared Vitest base and React/jsdom configurations (`@gibiverse/vitest-config`).                                                                        | App-specific test suites or MSW handlers.                                                             |
| `scripts/`                | Repository maintenance checks such as `check-glossary.ts`.                                                                                             | Runtime application code.                                                                             |
| `docs/`                   | Living architecture docs (`architecture.md`), product scope (`project-overview.md`), agent guides (`docs/agents/`), and historical ADRs (`docs/adr/`). | Runtime configuration.                                                                                |

## Storage Model

| Store                        | What Lives Here                                                                                                                                                                                                                                                                                                                                                                            | Notes                                                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL (via Drizzle ORM) | All relational data across 5 schema modules in `apps/api/src/db/schema/`: `auth.ts` (Better Auth `user`, `session`, `account`, `verification`), `academic.ts` (`University`, `Department`, `Course`), `course-material.ts` (Course Material metadata & `storageKey`), `question.ts` (Questions & Answers with `acceptedAnswerId`), and `vote.ts` (per-Student Votes on Questions/Answers). | Academic directory rows are seeded via `apps/api/src/db/seed.ts`. Votes use transactional serialization and unique constraints (ADR 0004).                                  |
| Local Disk (`./uploads`)     | Binary payloads for uploaded Course Materials (`.pdf`, `.docx`, `.pptx`, `.png`, `.jpg`, `.jpeg`, `.webp`, max 50 MB).                                                                                                                                                                                                                                                                     | Managed by `LocalStorage` (`STORAGE_LOCAL_PATH`). `STORAGE_PROVIDER=s3` in `apps/api/src/storage/index.ts` intentionally throws as unimplemented in v1.                     |
| Cache                        | **None.**                                                                                                                                                                                                                                                                                                                                                                                  | No Redis, Memcached, or Next.js Data Cache / `cacheComponents` layer is used. Data-fetching pages export `dynamic = "force-dynamic"` so SSR always reads live API/DB state. |

## Auth and Access Model

- **Session mechanism:** Better Auth is mounted at `/api/auth/*` on `apps/api` and uses HTTP-only `SameSite=Lax` cookies.
- **Single-origin proxy:** `apps/web/next.config.ts` rewrites `/api/:path*` to `API_URL` (`http://localhost:8787` by default), keeping browser requests and auth cookies on `http://localhost:3000` without CORS (ADR 0001).
- **SSR & route guards:**
  - `apps/web/proxy.ts` redirects unauthenticated visitors away from `/course-materials/upload` and `/questions/ask` to `/sign-in`, and redirects signed-in users away from `/sign-in` and `/sign-up` to `/`.
  - Server Components call `getServerClient()` (`apps/web/lib/server-api-client.ts`) to forward incoming `cookie` headers to Hono during SSR.
- **API middleware:**
  - `requireAuth` (`apps/api/src/middleware/auth.ts`) rejects unauthenticated requests with `401 Unauthorized` on all write endpoints (`POST /api/course-materials`, `POST /api/questions`, `POST /api/questions/:id/answers`, `POST /api/questions/:id/accept`, `POST /api/votes`).
  - `optionalAuth` attaches the `Student` if a valid session cookie is present (used on `GET /api/questions`, `GET /api/questions/:id`, and `GET /api/search` to compute `studentVote`), while still allowing unauthenticated reads.
- **Roles & ownership:**
  - Every authenticated user has a single `Student` role; there are no admin, moderator, or instructor roles.
  - **Accepted Answer ownership:** Only the `Student` who authored a `Question` can accept or unaccept an `Answer` on it (`POST /api/questions/:id/accept`); other Students receive `403`.
  - **Vote ownership:** Each `Student` may hold at most one active `Vote` (`+1` or `-1`) per Question or Answer; repeating the same vote toggles it off.

## AI and Background Tasks

- **None in v1.** Gibiverse has no AI/LLM runtime, embeddings pipeline, background job queue, cron workers, or async event bus. All mutations (including file writes to `LocalStorage` and transactional Vote updates) execute synchronously within the HTTP request lifecycle.

## Invariants

These rules must never be violated across the codebase:

1. **Single-origin API & typed client boundary:** Browser and SSR code in `apps/web` must call Hono endpoints through `@gibiverse/api-client` via the `/api/*` Next.js rewrite, never by hardcoding cross-origin `API_URL` calls in client components or bypassing shared contracts. _(Intentional exceptions: `XMLHttpRequest` in `apps/web/lib/upload-course-material.ts` for upload progress events, and `fetch(fileUrl)` in `apps/web/components/course-material-preview/docx-preview.tsx`.)_
2. **One canonical contract source (`@gibiverse/shared`):** Validation schemas and domain types must live in `packages/shared` (pure TypeScript + Zod, zero server-only imports) and be reused by both `apps/api` (`@hono/zod-validator`) and `apps/web`. Never duplicate schemas across apps.
3. **Base UI composition (`render`, never `asChild`):** UI primitives in `packages/ui` and `apps/web` use `@base-ui/react` with the `render` prop (and `nativeButton={false}` on non-button elements, enforced by ESLint). Never introduce Radix UI or `asChild` (`docs/code-standards.md`).
4. **Standardized Vitest, MSW, and Playwright testing:** Unit and integration tests use Vitest (`@gibiverse/vitest-config`), frontend API mocking and network-failure simulation use MSW, API integration tests run against Docker Compose PostgreSQL (`postgres-test`), and end-to-end browser flows use Playwright. Never introduce Jest (`docs/code-standards.md`, ADR 0008).
5. **No `as unknown` type escapes:** Type-casting through `as unknown` is forbidden across TypeScript files (enforced by ESLint `no-restricted-syntax`).
6. **Canonical domain terminology:** Code and domain modules must use canonical terms from `GLOSSARY.md` (`Student`, `Course Material`, `Academic Period`, `Question`, `Answer`, `Accepted Answer`, `Vote`, etc.) rather than forbidden synonyms (`pnpm check-glossary`, enforced on pre-commit).
7. **Transactional vote integrity:** Vote mutations (`POST /api/votes`) must run inside a database transaction that updates the `votes` row and target score atomically (ADR 0004).

## End-to-End Request Lifecycle

1. **Browser & Next.js Proxy (`apps/web`)**:
   - All browser requests hit the single origin (`http://localhost:3000`).
   - `apps/web/next.config.ts` rewrites `/api/:path*` to the Hono API server (`API_URL`, default `http://localhost:8787`), keeping HTTP-only `SameSite=Lax` Better Auth session cookies on one origin without CORS.
   - Server Components forward incoming `cookie` headers when calling `@gibiverse/api-client` so authenticated **Student** sessions are preserved during dynamic SSR.
   - Client and Server Components use `@gibiverse/api-client` (built on Hono's `hc` RPC client) for end-to-end typed requests and responses.

2. **Hono Composition Root (`apps/api/src/app.ts`)**:
   - `createApp()` wires shared dependencies (Drizzle database instance, Better Auth, storage provider) and mounts thin route factories.
   - Requests pass through `requireAuth` middleware on protected endpoints to resolve the authenticated **Student** (or `optionalAuth` on public Q&A/search reads).
   - Routes validate input with `@hono/zod-validator` using schemas from `@gibiverse/shared/validation` and delegate to domain modules.

3. **Domain Modules (`apps/api/src/modules/`)**:
   - Each domain area (`academic/`, `course-materials/`, `overview/`, `qa/`, `search/`, `voting/`) exports a factory function (e.g., `createQa(deps)`) that encapsulates business rules and database queries.
   - Shared query helpers (such as `studentVoteProjection` in `apps/api/src/lib/queries.ts`) ensure consistent joins and **Student** **Vote** projections across modules.

4. **Drizzle ORM & Storage (`apps/api/src/db/`, `apps/api/src/storage/`)**:
   - `apps/api/src/db/schema/` defines PostgreSQL tables for **University**, **Department**, **Course**, **Course Material**, **Question**, **Answer**, and **Vote**, plus Better Auth tables.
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
   - Write unit and integration tests in `apps/api/test/` using Vitest against Docker Compose PostgreSQL (`postgres-test`).
5. **Typed Client & UI (`packages/api-client`, `apps/web`, `packages/ui`)**:
   - Consume the new route via `@gibiverse/api-client` (types update automatically from `apps/api/src/app.ts`).
   - Build UI components using `@gibiverse/ui` (`@base-ui/react` with the `render` prop, never `asChild`).
   - Verify rendered views in a headless browser via `browser_eval` when changing UI.
6. **Verify**:
   - Run `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm check-glossary`, and `pnpm test` (plus `pnpm test:e2e` for end-to-end browser flows).
