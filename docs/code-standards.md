# Code Standards

Implementation rules and conventions for Gibiverse. See [ui-context.md](ui-context.md) for visual tokens.

## 1. Formatting & Linting

- **Prettier (`.prettierrc`):** LF line endings, no semicolons (`"semi": false`), double quotes (`"singleQuote": false`), 2-space indent, ES5 trailing commas, 80-character print width, and `prettier-plugin-tailwindcss` sorting classes inside `cn` and `cva`.
- **ESLint (`packages/eslint-config/`):**
  - Never use `as unknown` type escapes (`no-restricted-syntax`). Narrow types or type boundaries properly.
  - Always pass `nativeButton={false}` when using `<Button render={...}>` with a non-button target such as Next.js `<Link>` (enforced by ESLint).
  - Declare any new environment variables in `turbo.json` (`turbo/no-undeclared-env-vars`), including `S3_*` and `EMAIL_*` vars.

## 2. TypeScript Conventions

- **Strict compiler settings (`packages/typescript-config/base.json`):** `strict: true`, `noUncheckedIndexedAccess: true`, `isolatedModules: true`, `module: "NodeNext"`, `moduleResolution: "NodeNext"`.
- **Handle indexed access safely:** Because `noUncheckedIndexedAccess` is enabled, always guard array/record lookups (`arr[0]`, `record[key]`) before dereferencing.
- **ESM `.js` extensions in `apps/api`:** Relative imports inside `apps/api/src/` use `.js` extensions (e.g., `import { statusFor } from "../lib/result.js"`) to match `NodeNext` resolution.
- **Zero duplicate contracts:** Define Zod schemas, domain types, and shared constants once in `packages/shared/src/` and import them via `@gibiverse/shared/types`, `@gibiverse/shared/validation`, or `@gibiverse/shared/utils`. Never import server-only modules (`drizzle-orm`, `node:fs`, `better-auth`) inside `packages/shared`.
- **No `type` vs `interface` drift:** Prefer `type` aliases for object shapes, props, and union types to match `@gibiverse/shared` and `apps/api/src/lib/result.ts`.

## 3. File & Folder Organization

| Workspace / Path                         | Naming & Responsibility                                                                                                                                                                          |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/shared/src/types/`             | Pure TypeScript domain types and constants (kebab-case filenames: `course-material.ts`, `qa.ts`, `attachment.ts`, academic/query envelopes). Re-export from `index.ts`.                          |
| `packages/shared/src/validation/`        | Zod schemas shared between Hono validators and web forms (including scoped `COURSE_MATERIAL_ALLOWED_EXTENSIONS` / `COURSE_MATERIAL_MIME_BY_EXT` and Attachment limits).                          |
| `apps/api/src/routes/`                   | Thin Hono route factories (`createQuestionRoutes`, `createCourseMaterialRoutes`, etc.).                                                                                                          |
| `apps/api/src/modules/<domain>/index.ts` | Domain module factories (`createAcademic`, `createAccount`, `createCourseMaterials`, `createDashboard`, `createQa`, `createOverview`, `createSearch`) owning business logic and Drizzle queries. |
| `apps/api/src/db/schema/`                | Drizzle `pgTable` definitions (`auth.ts`, `academic.ts`, `course-material.ts`, `question.ts`, `qa-attachment.ts`).                                                                               |
| `apps/api/src/storage/`                  | `StorageProvider` contract, S3-compatible adapter, and HMAC-signed `LocalStorage` provider.                                                                                                      |
| `apps/api/src/email/`                    | `EmailProvider` contract and adapters (`brevo`, `resend`, `smtp`, `console`, `sink`).                                                                                                            |
| `apps/api/src/lib/`                      | Shared API helpers (`result.ts`, `validation.ts`, `auth.ts`, `env.ts`, `json.ts`, `sql.ts`).                                                                                                     |
| `apps/web/app/`                          | App Router pages (`page.tsx`), feature-local client shells (`*-client.tsx`), and pure view-model helpers (`presentation.ts`).                                                                    |
| `apps/web/components/`                   | Reusable feature UI components (kebab-case filenames), including picker wrappers (`UniversityCombobox`, `DepartmentCombobox`, `CourseCombobox`) and `MarkdownComposer`.                          |
| `packages/ui/src/components/`            | Shared Base UI primitives (`@gibiverse/ui/components/*`), including `combobox.tsx` wrapping `@base-ui/react/combobox`.                                                                           |

## 4. API Route & Domain Module Patterns

- **Composition root (`apps/api/src/app.ts`):** Wire dependencies (`db`, `auth`, `storage`, `email`) once in `createApp()` and pass domain module instances into route factories. There is no voting module in v2.
- **Thin routes:** Every route handler in `apps/api/src/routes/` must only:
  1. Attach `requireAuth` on every write and private endpoint. Public reads are unauthenticated (`optionalAuth` is removed from public Q&A/search reads; keep the helper only for future auth-aware reads).
  2. Validate inputs with `zValidator("json" | "query" | "form", schema, validationErrorHandler(...))` using schemas from `@gibiverse/shared/validation`. `PATCH` routes accept partial payloads requiring at least one editable field.
  3. Delegate to a domain module method.
  4. Map `Result<T>` failures via `statusFor(result.error)`; `DELETE` routes return `204`, downloads return `302`, and conflicts (`409`) use the `"conflict"` error code.
- **Domain `Result<T>` pattern (`apps/api/src/lib/result.ts`):** Domain modules return `ok(data)` or `err(code, message)` (`"validation" | "not_found" | "forbidden" | "conflict"`) instead of throwing HTTP errors or touching Hono `Context`.
- **Author-only mutations & transactions:** Content edits/deletes enforce `row.userId === user.id`; non-authors and anonymized `Deleted User` rows receive `"forbidden"` (`403`). Question delete and Answer delete lock the parent question with `FOR UPDATE` inside `db.transaction(...)`; Question delete returns `"conflict"` when `answerCount > 0`; Answer delete clears `question.acceptedAnswerId` via `ON DELETE SET NULL` and decrements `answerCount`. No `Moderator`/`Admin` override exists in v2 (ADR 0015).
- **DB-first deletion with best-effort storage cleanup:** Delete rows inside the transaction (`RETURNING file_path` for Course Materials and Attachment keys), commit, then call `StorageProvider.delete(key)` in `try/catch`; log a structured error (entity ID + storage key) on failure while still returning `204`. Never call storage deletes before the DB transaction commits.
- **`editedAt` semantics:** Set nullable `editedAt` only when a content edit changes normalized stored values; do not set it on no-op saves, counter increments, acceptance toggles, or migrations. Keep it separate from `updatedAt` (`ADR 0015`).
- **Presigned uploads only:** All file creates go through `upload-intent` -> direct browser `PUT` -> server confirm; never reintroduce multipart or streaming proxy uploads/previews. Confirm verifies the HMAC `uploadToken` signature, expiry, `studentId` ownership, `storage.head(pendingKey)` existence and exact `fileSize`, then promotes with `copy`/`delete` (or rename locally) and deletes the promoted key if the DB insert fails. Course Material confirm also checks the first 16 magic bytes with `storage.readRange` (`%PDF-` or `PK\x03\x04`; delete pending + `400` on mismatch) (ADR 0012, ADR 0014).
- **Storage abstraction:** Routes and modules depend only on the `StorageProvider` interface; never call `node:fs` or S3 SDKs directly outside `apps/api/src/storage/`. Keys use the canonical prefixes (`pending/course-materials/...`, `course-materials/<materialId>/<safeName>`, `pending/qa-attachments/...`, `qa-attachments/<question|answer>/<targetId>/<attachmentId>/<safeName>`).
- **Email abstraction:** Send verification, password-reset, and delete-account mail through `EmailProvider` via non-blocking `void sendEmail(...)` with server-side error logging. Production startup must fail fast on missing or dev-only email config (ADR 0013).
- **Search & pagination:** Use generated `STORED` `tsvector` columns + `course_id = ANY($ids)` pre-resolution, `pg_trgm` only on title/code columns and only as a fallback when FTS + `course.code` prefix return `0` rows and `length(q) >= 3`, explicit similarity predicates (never session `SET` on Neon `-pooler`), `400` (`"Invalid cursor"`) for malformed cursors, keyset envelopes for `/api/course-materials` & `/api/questions`, bounded offset (`page <= 100`, uniform max `50`) for `/api/courses` & `/api/search`, and `relevance` default when `q` is present (ADR 0011).
- **Anonymized authors:** Author joins use `LEFT JOIN user`, returning `studentId: null` and `"Deleted User"` when `userId` is `NULL`; retain `studentId` / `studentName` JSON keys on read DTOs (ADR 0010).

## 5. Frontend & Next.js Patterns

- **Dynamic SSR:** Export `export const dynamic = "force-dynamic"` on data-fetching App Router pages so SSR always reflects live database and session state.
- **Typed API consumption:**
  - In Server Components, use `getServerClient()` (`apps/web/lib/server-api-client.ts`) so incoming `cookie` headers are forwarded to Hono.
  - In Client Components, use `@gibiverse/api-client` (`createApiClient("")`) through the single-origin `/api/*` rewrite.
  - Only deviate where RPC cannot support the transport: `XMLHttpRequest` direct `PUT` to a presigned upload URL for progress in `apps/web/lib/upload-course-material.ts`, and direct `fetch()`/PDF.js reads of presigned `preview-url` or `/api/files/:key` URLs for document previews (with plain `<img>` for presigned Attachment URLs).
- **Base UI composition:** Import primitives from `@gibiverse/ui/components/*` and compose links/triggers with the `render` prop (`<Button render={<Link href="/courses" />} nativeButton={false}>`). Use the `Combobox` wrapper (`@base-ui/react/combobox`) for academic type-ahead pickers; never use Radix `asChild`.
- **URL & filter state (ADR 0011):**
  - Keyset routes (`/course-materials`, `/questions`) use a "Load more" button appending client state and never put `?cursor=` in URLs; sync filter/sort changes via `window.history.replaceState` and read initial filters/sort from `await searchParams`.
  - Offset routes (`/courses`, `/search` tabs) drive Prev/numbered/Next through `?page=` in RSC, resetting to `page=1` on query/filter/sort changes; switching `/search` tabs resets tab filters to `?q=...&type=<tab>&page=1`.
  - Preload only `universities` (plus `departments` on `/courses` and `/search`) during SSR — never full course lists. Course comboboxes lazy-fetch `GET /api/courses` (`q`, `universityId`, `departmentId`, `pageSize=20`) with `200ms` debounce, `AbortController`, brief in-memory cache, strict `University -> Course`/`Department` cascade (dependents disabled until University selected), and `selectedCourse` label hydration via one-shot `GET /api/courses/:id`.
- **Markdown & math rendering (ADR 0016):** Render Q&A bodies in Server Components through `react-markdown` (no `rehype-raw`) + `remark-gfm({ singleTilde: false })` + `remark-math` -> `rehype-sanitize` -> `rehype-katex` with hardened KaTeX options (`trust: false`, `maxExpand: 1000`, `maxSize: 10`, `strict: "warn"`), `disallowedElements: ["img"]` (Gibiverse Attachments only), and `katex/dist/katex.min.css` imported once in `apps/web/app/layout.tsx`. Share one `MarkdownComposer` with Write/Preview tabs across ask/answer/edit; strip Markdown/math syntax in `QuestionCard` and search snippets. Never use `dangerouslySetInnerHTML` for user content or `@tailwindcss/typography`.
- **Auth UX & routes (`apps/web/proxy.ts`):** Protect `/course-materials/upload`, `/questions/ask`, `/dashboard`, and `/dashboard/account` (redirect to `/sign-in?callbackUrl=...`); keep `/forgot-password` and `/reset-password` public. `/sign-up` shows the check-email state + 60-second resend cooldown; `/sign-in` links forgot-password and handles `403 EMAIL_NOT_VERIFIED` with resend; `/forgot-password` shows a generic confirmation; `/reset-password` handles `?token=` and `?error=INVALID_TOKEN`.
- **Edit/delete & preview UI (ADR 0014, ADR 0015):** Use `Dialog` forms for Course Material/Question edits (Answer inline on `/questions/[id]`, `Dialog` from `/dashboard`) and destructive confirmation `Dialog`s for deletes (never `window.confirm`); warn when deleting an Accepted Answer; disable Question delete with `"Cannot delete a question that has answers"` when `answerCount > 0`. Preview PDFs with `react-pdf` (`enableXfa: false`, local worker — `pdfjs-dist` v6 removed `isEvalSupported`), DOCX with `mammoth` + `DOMPurify` (10 MB auto-preview guard, "Preview anyway"), and refresh an expired `preview-url` once before showing the error + Download fallback.
- **Pure presentation helpers:** Keep formatting, label mapping, and view-model transforms in `presentation.ts` files alongside routes so they are unit-testable without React/DOM.
- **Styling:** Use Tailwind utility classes with semantic tokens from [ui-context.md](ui-context.md) and combine conditional classes with `cn(...)`. Never hardcode hex colors. Follow the inline picker, Attachment gallery, and Dashboard patterns locked in [ui-context.md](ui-context.md).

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
  - `apps/e2e/` — Playwright end-to-end browser tests.
- **Isolation, fixtures, and shuffling:**
  - Test shuffling (`sequence: { shuffle: true }`) is enabled in `@gibiverse/vitest-config` to expose hidden ordering dependencies.
  - Scope fixtures per test and register cleanup via `onTestFinished(...)` (database rows, MSW handlers, temporary files) instead of sharing mutable state across tests.
  - Seed test Users as verified (`email_verified = true` / test helpers mark them verified); use `EMAIL_PROVIDER=sink` with `GET`/`DELETE /api/test-emails` for Playwright auth flows, and seed verified Users directly for non-auth E2E fixtures. Vitest passes an injectable in-memory `EmailProvider` sink to `createAuth()` / `createApp()`.
- **Glossary naming in tests:** Use canonical terms from `GLOSSARY.md` (`User`, `Account`, `Student`, `Course Material`, `Academic Period`, `Attachment`, `Question`, `Answer`, `Accepted Answer`) in test descriptions, fixture builders, and assertions.
- **No polling sleeps:** Never use `setTimeout` polling loops in tests or app code; await explicit promises, events, or hooks. For agent/command waiting, use reactive wakeups (`NotificationTimeoutSeconds` on `run_command`, subagent completion messages, or `schedule` with `TimerCondition`) instead of `sleep` or `while` polling loops.
- **UI visual verification:** When changing UI layout, styling, or components, verify the rendered views in a headless browser via `browser_eval` (`next-devtools` MCP) before requesting human review (check layout, responsive rendering, and browser console errors).

## 7. Execution Boundaries: Sandbox vs Host

- Run local builds, typechecks, lints, and tests inside the default sandbox.
- Run `gh` CLI commands and git writes (`git commit`, `git push`, `git fetch`/`pull`, or `.git/` lockfile operations) outside the sandbox (`BypassSandbox: true`) when the sandbox blocks network, host auth, or `.git` writes, keeping them separate from local build/test commands.

## 8. Domain Vocabulary

- Use canonical terms from [GLOSSARY.md](../GLOSSARY.md) (`University`, `Department`, `Course`, `Course Material`, `Course Material Type`, `Academic Period`, `User`, `Account`, `Student`, `Attachment`, `Q&A`, `Question`, `Answer`, `Accepted Answer`; `Profile` and `Vote` are deferred) in code, types, and UI copy.
- Verify with `pnpm check-glossary` (also enforced by pre-commit hook). `account(s)` and `profile(s)` were removed from `scripts/check-glossary.ts` `domainRules` in v2 (ADR 0010); `member(s)` remains avoided.
