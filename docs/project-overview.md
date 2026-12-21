# Project Overview

## Overview

Gibiverse is a web application where university students share Course Materials and collaborate through course-scoped Q&A organized around a seeded academic directory (`University -> Department -> Course`). Built as a pnpm + Turborepo monorepo with a Next.js App Router frontend (`apps/web` on Vercel Hobby), a Hono API (`apps/api` on Railway Free), PostgreSQL via Drizzle ORM on Neon Free, Better Auth cookie sessions with email verification and password reset, transactional email via a pluggable `EmailProvider`, and a private Backblaze B2 bucket accessed through a presigned `StorageProvider` (with HMAC-signed `LocalStorage` parity for local development and E2E), Gibiverse lets any visitor browse courses, Course Materials, Questions, and search results. Signed-in Students can upload Course Materials, ask Questions, post Answers, accept an Answer on their own Question, edit and delete their own content, and manage their account from a private dashboard. v2 is deliberately free of social and engagement features: Q&A `Vote` is removed for this launch and deferred with public profiles, reactions, and other social mechanics.

## Goals

1. **Centralize course-scoped study resources:** Every Course Material and Question is linked to a specific `Course` under a seeded `University` and `Department`, eliminating uncategorized uploads or off-course threads.
2. **Support low-friction discovery without a mandatory sign-up wall:** Visitors can browse the home overview (`/`), Course Directory (`/courses`), Course Material catalog (`/course-materials`), Q&A catalog (`/questions`), detail pages, and unified search (`/search`) without authenticating, with paginated catalogs, PostgreSQL full-text search, and searchable type-ahead academic pickers.
3. **Restrict write actions to authenticated, verified Students:** Uploading Course Materials, asking Questions, posting Answers, accepting Answers, editing/deleting content, and account management require a verified Better Auth session (`requireAuth`) and preserve the caller's ownership rules; public reads need no session lookup.
4. **Keep file handling predictable, validated, and production-ready:** Enforce `Course Material` uploads as `.pdf`, `.docx`, or `.pptx` (max 50 MB) and Q&A `Attachment`s as PNG, JPEG, or WebP images (max 4 images per Question or Answer, max 5 MB each). Route all uploads through a presigned upload-intent flow to private object storage, validate magic bytes on confirm, preview PDFs/DOCX safely (`.pptx` download-only), and sweep abandoned pending uploads after 24 hours.
5. **Maintain strict type, schema, and domain-language consistency:** Share all Zod validation schemas and TypeScript domain types in `@gibiverse/shared`, consume API endpoints through `@gibiverse/api-client`, and enforce canonical terminology from `GLOSSARY.md` (`pnpm check-glossary`).

## Core User Flow

1. **Landing and browsing (`/`):** A visitor opens `/` and sees recent Course Materials, recent Questions ("Recent Questions", newest first), and quick links to the Course Directory (`/courses`), Course Materials (`/course-materials`), Q&A (`/questions`), and Search (`/search`).
2. **Exploring by Course (`/courses` -> `/courses/[id]`):** The visitor filters Courses with searchable `University` and `Department` comboboxes and a text query (with `q` defaulting to relevance ordering), pages through bounded results, and opens a Course Details Hub (`/courses/[id]`) showing Course metadata and counts alongside paginated Course Materials and Questions tabs.
3. **Inspecting a Course Material (`/course-materials/[id]`):** The visitor opens a Course Material detail page to view its title, `Course Material Type`, `Academic Period`, and associated `Course`, preview PDF or DOCX files inline (`.pptx` downloads only), or download the file via a redirecting download endpoint.
4. **Reading a Q&A thread (`/questions/[id]`):** The visitor opens a Question detail page to read Markdown + LaTeX Question and Answer bodies, view image `Attachment`s in a gallery with a lightbox, read flat Answers, and see any `Accepted Answer` badge and `"Edited <date>"` indicators.
5. **Authenticating (`/sign-up`, `/sign-in`, email flows):** When an unauthenticated visitor navigates to `/course-materials/upload`, `/questions/ask`, or `/dashboard` (or triggers a write action), `apps/web/proxy.ts` redirects them to `/sign-in`. They register at `/sign-up` (name, email, password) and receive a verification email (showing a "Check your email" state with resend), then verify and sign in; Google OAuth is also available. `/sign-in` links to `/forgot-password` and `/reset-password` for two-step password reset, and shows a resend-verification prompt when an unverified credential account tries to sign in.
6. **Uploading a Course Material (`/course-materials/upload`):** A signed-in Student selects a `University` and a `Course` belonging to that `University` via searchable comboboxes, enters a title, picks a `Course Material Type` (`exam`, `notes`, `slides`, `assignment`, `lab`, `other`), sets an `Academic Period` (`YYYY/YYYY semester 1|2` or `YYYY/YYYY summer`), and attaches a `.pdf`, `.docx`, or `.pptx` file (<= 50 MB). Submitting requests an upload intent, uploads the file directly to object storage with progress tracking, then confirms `POST /api/course-materials` and lands on the new `/course-materials/[id]` page.
7. **Asking, answering, editing, and accepting (`/questions/ask` and `/questions/[id]`):**
   - A signed-in Student goes to the dedicated full-page `/questions/ask` form, selects a `University` and `Course`, enters a title and Markdown/LaTeX body in the shared `MarkdownComposer` (with Preview and image `Attachment` uploads), and submits `POST /api/questions`.
   - Any signed-in Student can post an `Answer` on `/questions/[id]` (`POST /api/questions/:id/answers`) using the `MarkdownComposer` with up to 4 image `Attachment`s.
   - Authors can edit or delete their own Course Materials, Questions, and Answers from detail pages or `/dashboard`; a Question cannot be deleted while it has Answers (`409 Conflict`), while an Answer (including an Accepted Answer) can be deleted with a warning.
   - Only the Student who authored the Question can mark or unmark an `Accepted Answer` (`POST /api/questions/:id/accept`).
8. **Searching (`/search`):** Any visitor queries `/search` with keywords (full-text search with `pg_trgm` fallback for short queries/codes) and filters (`type`, `universityId`, `departmentId`, `courseId`, `courseMaterialType`, `sort`), with relevance defaulting when `q` is present, tab counts, and bounded pagination.
9. **Managing contributions and account (`/dashboard`, `/dashboard/account`):** A signed-in Student opens their private dashboard to browse, search, filter, sort, edit, and delete their own Course Materials, Questions, and Answers, and visits Account Settings to edit their display name, change or set a password, link/unlink Google sign-in, or delete their account (which anonymizes and preserves their contributions as `"Deleted User"`).

## Features by Category

### Academic Course Directory

- Seeded hierarchy of `University` -> `Department` -> `Course` (`GET /api/universities`, `GET /api/departments`, `GET /api/courses`, `GET /api/courses/:id`; no user-created academic entities in v2).
- Searchable type-ahead combobox pickers (`UniversityCombobox`, `DepartmentCombobox`, `CourseCombobox`) wrapping a shared `@base-ui/react` `Combobox` primitive, with strict `University -> Department` and `University -> Course` cascade.
- Course Directory page (`/courses`) with `University` and `Department` combobox filters, text query, `code-asc` / `materials-desc` / `qa-desc` sorting, relevance default when searching, and bounded `?page=` pagination.
- Course Details Hub (`/courses/[id]`) displaying Course info and counts, with SSR-preloaded paginated Course Materials and Questions tabs.

### Course Material Sharing

- Filterable Course Material catalog (`/course-materials`) with always-visible inline `University` + `Course` comboboxes, `Course Material Type` pills, `newest` / `oldest` sort, and keyset cursor "Load more" pagination.
- Authenticated upload flow (`/course-materials/upload`) with `University -> Course` comboboxes, `Course Material Type`, `Academic Period`, and strict `.pdf` / `.docx` / `.pptx` validation at 50 MB max via presigned upload-intent, direct `PUT`, and JSON confirm with magic-byte checks.
- Course Material detail page (`/course-materials/[id]`) with inline PDF preview (`react-pdf` zoom/page/keyboard controls) and DOCX preview (`mammoth` + `DOMPurify`, 10 MB auto-preview guard), `.pptx` download-only fallback, 15-minute `preview-url` refresh on expiry, and download via `302` redirect.
- Author-only metadata editing (`title`, `courseMaterialType`, `academicPeriod`, `courseId`; file binary immutable) and hard deletion with best-effort storage cleanup.

### Course-Scoped Q&A

- Filterable Question catalog (`/questions`, with `/qa` redirecting to `/questions`) with inline `University` + `Course` comboboxes, `newest` / `oldest` sorting, `unanswered=true` boolean toggle filter, and keyset "Load more" pagination.
- Dedicated full-page Question creation (`/questions/ask`) using the shared `MarkdownComposer` (Write/Preview tabs, formatting toolbar, `\$` hint, chip-strip image upload tray).
- Question detail view (`/questions/[id]`) rendering Markdown + LaTeX in Server Components, image `Attachment` gallery below the body with `Dialog` lightbox, flat Answers, `Accepted Answer` status, and `"Edited <date>"` indicators.
- Question-author-only `Accepted Answer` selection (`POST /api/questions/:id/accept`), plus author-only editing and deletion rules for Course Materials, Questions, and Answers.
- No Q&A `Vote` feature in v2.

### Overview & Search

- Home overview (`/`, `GET /api/overview`) surfacing recent Course Materials, recent Questions ordered newest-first, and entry points into core workflows.
- Unified search (`/search`, `GET /api/search`) across Course Materials, Questions, and Courses with PostgreSQL full-text search, `pg_trgm` fallback with `matchMode` notice, tab counts, facet filters, relevance-first sorting, and bounded pagination.
- Searchable type-ahead pickers backed by `GET /api/courses` (`q`, `universityId`, `departmentId`, `pageSize=20`) with debounce, cancellation, caching, and label hydration.

### Authentication, Email & Account Management

- Email/password sign-up (`/sign-up`) and sign-in (`/sign-in`), plus Google OAuth (`socialProviders.google` via `GoogleAuthButton`), powered by Better Auth mounted at `/api/auth/*`.
- Required email verification (`requireEmailVerification: true`, 24-hour links) and two-step password reset (`/forgot-password`, `/reset-password`, 1-hour tokens, session revocation on reset) via a transactional `EmailProvider` (`brevo` initial production default, config-only `resend` swap, Mailpit `smtp` local dev, `console` fallback, `sink` for tests).
- Single-origin `/api/*` rewrite in `apps/web/next.config.ts` so browser cookies work seamlessly between Next.js and Hono.
- Route protection in `apps/web/proxy.ts` redirecting unauthenticated users away from `/course-materials/upload`, `/questions/ask`, `/dashboard`, and `/dashboard/account` to `/sign-in?callbackUrl=...`, and redirecting signed-in users away from `/sign-in` and `/sign-up`; `/forgot-password` and `/reset-password` remain public.
- Private `/dashboard` (personal Course Materials, Questions, and Answers with URL-synced search/filter/sort dropdowns, 20-item pages, and Edit/Delete slots) and `/dashboard/account` (editable name, immutable email, password change or set, Google link/unlink, account deletion that anonymizes contributions).

## In Scope

- `User` / `Account` / `Student` role model (`user.role` defaulting to `"student"`), Better Auth email/password and Google OAuth, email verification, password reset, and private dashboard/account management.
- Read-only seeded academic catalog (`University`, `Department`, `Course`) with searchable type-ahead comboboxes and a Course Details Hub.
- Course Material presigned upload-intent flow, strict `.pdf` / `.docx` / `.pptx` validation (50 MB max, magic-byte checks), private object storage with `LocalStorage` dev/E2E parity, inline PDF/DOCX preview, redirect downloads, metadata editing, and hard deletion.
- Course-scoped Questions with Markdown + LaTeX, flat Answers, image-only Q&A `Attachment`s (PNG/JPEG/WebP, max 4 per Question or Answer, 5 MB each), `Accepted Answer` selection, and author editing/deletion.
- PostgreSQL full-text search + `pg_trgm` fallback, keyset cursor pagination on Course Materials and Questions, bounded offset pagination on Courses and Search, and standardized `kebab-case` sorting/filtering without social/engagement metrics.
- Shared validation/types in `@gibiverse/shared`, typed RPC client in `@gibiverse/api-client`, UI primitives in `@gibiverse/ui` (`@base-ui/react` + Tailwind), and transactional email via `EmailProvider`.

## Out of Scope

Do **not** implement, scaffold, or add dependencies for any of the following in v2 unless a new ADR explicitly brings them into scope:

- **Social & engagement features:** Q&A `Vote` (removed for v2), likes/helpful reactions, views, saves/Bookmarks, download counts, public `Student` profiles, following `Student`s, direct messages, and public reputation leaderboards. `Vote` remains defined in `GLOSSARY.md` as `_(deferred out of v2)_`.
- **AI features:** Document summaries, semantic/vector search, and AI Q&A (deferred to a later version).
- **Notifications:** In-app or email notifications for new `Answer`s or `Accepted Answer`s.
- **Content reporting, moderation queues, and Admin Dashboard:** Deferred until a dedicated admin system is built separately.
- **`Course` requests and user-created academic entities:** `University`, `Department`, and `Course` stay seeded in v2; Students cannot create, edit, or delete them via UI or API.
- **Threaded comments / replies:** Answers stay flat responses to a Question; no comments on Answers or Course Materials.
- **Non-image Q&A Attachments:** Q&A Attachment uploads support images only (PNG, JPEG, WebP; no SVG, GIF, or arbitrary files).
- **Course Material description field:** Retain ADR 0005's minimal metadata (`title`, `courseMaterialType`, `academicPeriod`, `courseId`, file metadata) — no separate description field.
- **Separate year/semester fields:** Academic timing on Course Materials stays in the single `academic_period` string (ADR 0005).
- **Department picker in creation forms:** `/course-materials/upload` and `/questions/ask` use `University -> Course` selection without an intermediate Department selector (ADR 0005).
- **Soft delete, edit history, or content revisions:** Author deletion is a hard delete; `editedAt` shows only the latest edit with no revision history.
- **Account affiliation and avatar uploads:** `/dashboard/account` edits only display name and credentials; no `University`/`Department` affiliation fields on `user` and no avatar upload (Google image remains read-only).
- **Database caches and server-side application caches:** No Redis, Memcached, or Next.js Data Cache / `cacheComponents` layer; data-fetching pages remain `force-dynamic`.
- **Additional OAuth / enterprise SSO / magic-link auth:** Email/password and Google OAuth via Better Auth only.
- **Disallowed tooling:** Do not introduce Radix UI (`asChild`) or Jest (`docs/code-standards.md`).

## Success Criteria

A change or v2 milestone is complete when all of the following are verifiable:

1. **Auth, email & route guards:**
   - Unauthenticated requests to `/course-materials/upload`, `/questions/ask`, `/dashboard`, and `/dashboard/account` redirect to `/sign-in`.
   - Unauthenticated `POST`/`PATCH`/`DELETE` requests to `/api/course-materials*`, `/api/questions*`, and account endpoints return `401`.
   - A user can register at `/sign-up` (seeing the check-email state), verify their email, sign in at `/sign-in`, reset a forgotten password via `/forgot-password` and `/reset-password`, and remain authenticated across SSR page reloads.
   - New credential accounts cannot sign in before verifying; existing unverified v1 accounts are prompted to verify; Google OAuth sign-in works without an extra email step.
2. **Academic browsing:**
   - Visitors on `/courses` can pick `University` and `Department` via disabled-until-cascaded comboboxes, search text with relevance ordering, page through results, and open `/courses/[id]` to view linked Course Materials and Questions.
3. **Course Material lifecycle:**
   - A signed-in Student can request an upload intent, upload a `.pdf`, `.docx`, or `.pptx` file (<= 50 MB) directly to storage, confirm creation, and land on `/course-materials/[id]`.
   - Invalid extensions/MIME pairings, oversized files, mismatched magic bytes, or invalid `academicPeriod` values are rejected with `400` (pending objects deleted on magic-byte mismatch).
   - Visitors can view `/course-materials/[id]`, preview PDF/DOCX via `preview-url` (with expired-URL refresh and download fallback), download via the `302` download route, and `.pptx` remains download-only.
   - Authors can edit Course Material metadata and delete their Course Material with best-effort storage cleanup; non-authors and anonymized rows receive `403`.
4. **Q&A lifecycle:**
   - A signed-in Student can post a Question at `/questions/ask` with Markdown/LaTeX and image `Attachment`s and view it at `/questions/[id]`.
   - A signed-in Student can post a flat Answer with Markdown/LaTeX and image `Attachment`s; the Question author can mark/unmark an `Accepted Answer` (`403` for others); Question delete is `409` while Answers exist; Answer delete clears Accepted Answer status and decrements the count.
   - Markdown renders sanitized with KaTeX math and only Gibiverse Attachment images; Attachment gallery/lightbox shows below bodies; `editedAt` indicators appear only after real edits.
5. **Search, Pickers & Overview:**
   - `/` displays recent Course Materials and "Recent Questions"; `/search` returns accurate FTS results with trigram fallback, `matchMode`, tab counts, relevance default, and bounded pagination.
   - `/course-materials` and `/questions` support keyset "Load more" (no `?cursor=` URL), uniform filters, and kebab-case sorts; `/api/courses` supports server-backed type-ahead (`relevance` default when `q` is set) and `CourseCombobox` hydrates pre-selected labels.
6. **Dashboard & account management:**
   - `/dashboard` lists the signed-in User's contributions with URL-synced search/filter/sort dropdowns, pagination, and Edit/Delete actions that update in place.
   - `/dashboard/account` supports name editing, password change/set, Google link/unlink with lockout prevention, and account deletion that replaces author names with `"Deleted User"` while preserving contributions.
7. **Automated checks & visual verification:**
   - `pnpm turbo lint typecheck format:check` passes with zero errors.
   - `pnpm check-glossary` passes with zero violations.
   - `pnpm test` (`test:unit` + `test:integration`) and `pnpm test:e2e` pass using Vitest, MSW, Testing Library, and Playwright (unit, jsdom component, MSW-mocked frontend integration, PostgreSQL API integration, and browser E2E tests).
   - UI changes are visually verified in a headless browser via `browser_eval` (`next-devtools` MCP) before requesting human review.
