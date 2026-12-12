# Code Standards

Implementation rules and conventions for Gibiverse. See [ui-context.md](file:///home/segni/gibiverse/docs/ui-context.md) for visual tokens.

## 1. Formatting & Linting

- **Prettier (`.prettierrc`):** LF line endings, no semicolons (`"semi": false`), double quotes (`"singleQuote": false`), 2-space indent, ES5 trailing commas, 80-character print width, and `prettier-plugin-tailwindcss` sorting classes inside `cn` and `cva`.
- **ESLint (`packages/eslint-config/`):**
  - Never use `as unknown` type escapes (`no-restricted-syntax`). Narrow types or type boundaries properly.
  - Always pass `nativeButton={false}` when using `<Button render={...}>` with a non-button target such as Next.js `<Link>` (enforced by ESLint).
  - Declare any new environment variables in `turbo.json` (`turbo/no-undeclared-env-vars`).

## 2. TypeScript Conventions

- **Strict compiler settings (`packages/typescript-config/base.json`):** `strict: true`, `noUncheckedIndexedAccess: true`, `isolatedModules: true`, `module: "NodeNext"`, `moduleResolution: "NodeNext"`.
- **Handle indexed access safely:** Because `noUncheckedIndexedAccess` is enabled, always guard array/record lookups (`arr[0]`, `record[key]`) before dereferencing.
- **ESM `.js` extensions in `apps/api`:** Relative imports inside `apps/api/src/` use `.js` extensions (e.g., `import { statusFor } from "../lib/result.js"`) to match `NodeNext` resolution.
- **Zero duplicate contracts:** Define Zod schemas, domain types, and shared constants once in `packages/shared/src/` and import them via `@gibiverse/shared/types`, `@gibiverse/shared/validation`, or `@gibiverse/shared/utils`. Never import server-only modules (`drizzle-orm`, `node:fs`, `better-auth`) inside `packages/shared`.
- **No `type` vs `interface` drift:** Prefer `type` aliases for object shapes, props, and union types to match `@gibiverse/shared` and `apps/api/src/lib/result.ts`.

## 3. File & Folder Organization

| Workspace / Path                         | Naming & Responsibility                                                                                                        |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `packages/shared/src/types/`             | Pure TypeScript domain types and constants (kebab-case filenames: `course-material.ts`, `qa.ts`). Re-export from `index.ts`.   |
| `packages/shared/src/validation/`        | Zod schemas shared between Hono validators and web forms. Re-export from `index.ts`.                                           |
| `apps/api/src/routes/`                   | Thin Hono route factories (`createQuestionRoutes`, `createCourseMaterialRoutes`, etc.).                                        |
| `apps/api/src/modules/<domain>/index.ts` | Domain module factories (`createQa`, `createCourseMaterials`, `createVoting`, etc.) owning business logic and Drizzle queries. |
| `apps/api/src/db/schema/`                | Drizzle `pgTable` definitions (`auth.ts`, `academic.ts`, `course-material.ts`, `question.ts`, `vote.ts`).                      |
| `apps/api/src/lib/`                      | Shared API helpers (`result.ts`, `queries.ts`, `validation.ts`, `auth.ts`, `env.ts`).                                          |
| `apps/web/app/`                          | App Router pages (`page.tsx`), feature-local client shells (`*-client.tsx`), and pure view-model helpers (`presentation.ts`).  |
| `apps/web/components/`                   | Reusable feature UI components (kebab-case filenames).                                                                         |
| `packages/ui/src/components/`            | Shared Base UI primitives (`@gibiverse/ui/components/*`).                                                                      |

## 4. API Route & Domain Module Patterns

- **Composition root (`apps/api/src/app.ts`):** Wire dependencies (`db`, `auth`, `storage`) once in `createApp()` and pass domain module instances into route factories.
- **Thin routes:** Every route handler in `apps/api/src/routes/` must only:
  1. Attach `requireAuth` (writes) or `optionalAuth` (reads needing `studentVote`).
  2. Validate inputs with `zValidator("json" | "query" | "form", schema, validationErrorHandler(...))` using schemas from `@gibiverse/shared/validation`.
  3. Delegate to a domain module method.
  4. Map `Result<T>` failures via `statusFor(result.error)`.
- **Domain `Result<T>` pattern (`apps/api/src/lib/result.ts`):** Domain modules return `ok(data)` or `err(code, message)` (`"validation" | "not_found" | "forbidden"`) instead of throwing HTTP errors or touching Hono `Context`.
- **Shared query projections:** Reuse helpers in `apps/api/src/lib/queries.ts` (such as `studentVoteProjection`) rather than duplicating vote-join SQL across modules.
- **Transactional writes:** Multi-step state mutations that update derived counts (such as Vote upsert/toggle + score update) must run inside `db.transaction(...)` (ADR 0004).

## 5. Frontend & Next.js Patterns

- **Dynamic SSR:** Export `export const dynamic = "force-dynamic"` on data-fetching App Router pages so SSR always reflects live database and session state.
- **Typed API consumption:**
  - In Server Components, use `getServerClient()` (`apps/web/lib/server-api-client.ts`) so incoming `cookie` headers are forwarded to Hono.
  - In Client Components, use `@gibiverse/api-client` (`createApiClient("")`) through the single-origin `/api/*` rewrite.
  - Only deviate where RPC cannot support the transport (`XMLHttpRequest` for upload progress in `apps/web/lib/upload-course-material.ts`, and `fetch(fileUrl)` for DOCX binary preview in `apps/web/components/course-material-preview/docx-preview.tsx`).
- **Base UI composition:** Import primitives from `@gibiverse/ui/components/*` and compose links/triggers with the `render` prop (`<Button render={<Link href="/courses" />} nativeButton={false}>`). Never use Radix `asChild`.
- **Pure presentation helpers:** Keep formatting, label mapping, and view-model transforms in `presentation.ts` files alongside routes so they are unit-testable without React/DOM.
- **Styling:** Use Tailwind utility classes with semantic tokens from [ui-context.md](file:///home/segni/gibiverse/docs/ui-context.md) and combine conditional classes with `cn(...)`. Never hardcode hex colors.

## 6. Testing Standards

- **Runners & libraries:**
  - **Vitest** (`@gibiverse/vitest-config`) for unit tests (`test:unit`), integration tests (`test:integration`), and V8 coverage (`test:coverage` via `@vitest/coverage-v8`).
  - **Testing Library** (`@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`) with `jsdom` for React component tests.
  - **MSW** (`msw`) for frontend API mocking and network-failure simulation in `apps/web` integration tests.
  - **Playwright** (`@playwright/test`) for end-to-end browser tests (`test:e2e`).
  - **Never introduce Jest.**
- **Test placement:**
  - `packages/shared/test/unit/` and `packages/api-client/test/unit/` — schema validation, typed client, and shared utility unit tests.
  - `apps/web/test/unit/` — pure presentation helper unit tests.
  - `apps/web/test/integration/` — jsdom/Testing Library component tests and MSW-mocked frontend integration tests.
  - `apps/api/test/unit/` — pure domain/helper unit tests without database I/O.
  - `apps/api/test/integration/` — domain module and HTTP integration tests against Docker Compose PostgreSQL (`postgres-test`).
  - `apps/web/e2e/` — Playwright end-to-end browser tests.
- **Isolation, fixtures, and shuffling:**
  - Test shuffling (`sequence: { shuffle: true }`) is enabled in `@gibiverse/vitest-config` to expose hidden ordering dependencies.
  - Scope fixtures per test and register cleanup via `onTestFinished(...)` (database rows, MSW handlers, temporary files) instead of sharing mutable state across tests.
- **Glossary naming in tests:** Use canonical terms from `GLOSSARY.md` (`Student`, `Course Material`, `Academic Period`, `Question`, `Answer`, `Accepted Answer`, `Vote`) in test descriptions, fixture builders, and assertions.
- **No polling sleeps:** Never use `setTimeout` polling loops in tests or app code; await explicit promises, events, or hooks. For agent/command waiting, use reactive wakeups (`NotificationTimeoutSeconds` on `run_command`, subagent completion messages, or `schedule` with `TimerCondition`) instead of `sleep` or `while` polling loops.
- **UI visual verification:** When changing UI layout, styling, or components, verify the rendered views in a headless browser via `browser_eval` (`next-devtools` MCP) before requesting human review (check layout, responsive rendering, and browser console errors).

## 7. Execution Boundaries: Sandbox vs Host

- Run local builds, typechecks, lints, and tests inside the default sandbox.
- Run `gh` CLI commands and git writes (`git commit`, `git push`, `git fetch`/`pull`, or `.git/` lockfile operations) outside the sandbox (`BypassSandbox: true`) when the sandbox blocks network, host auth, or `.git` writes, keeping them separate from local build/test commands.

## 8. Domain Vocabulary

- Use canonical terms from [GLOSSARY.md](file:///home/segni/gibiverse/GLOSSARY.md) (`University`, `Department`, `Course`, `Course Material`, `Course Material Type`, `Academic Period`, `Student`, `Q&A`, `Question`, `Answer`, `Accepted Answer`, `Vote`) in code, types, and UI copy.
- Verify with `pnpm check-glossary` (also enforced by pre-commit hook).
