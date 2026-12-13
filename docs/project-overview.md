# Project Overview

## Overview

Gibiverse is a web application where students share Course Materials and collaborate through course-scoped Q&A organized around a seeded academic directory (`University -> Department -> Course`). Built as a pnpm + Turborepo monorepo with a Next.js App Router frontend (`apps/web`), a Hono API backend (`apps/api`), PostgreSQL via Drizzle ORM, Better Auth cookie sessions, and local disk file storage (`./uploads`), Gibiverse lets any visitor browse courses, Course Materials, Questions, and search results, while signed-in Students can upload Course Materials, ask Questions, post Answers, accept an Answer on their own Question, and Vote on Questions and Answers.

## Goals

1. **Centralize course-scoped study resources:** Every Course Material and Question is linked to a specific `Course` under a seeded `University` and `Department`, eliminating uncategorized uploads or off-course threads.
2. **Support low-friction discovery without a mandatory sign-up wall:** Visitors can browse the home overview (`/`), Course Directory (`/courses`), Course Material catalog (`/course-materials`), Q&A catalog (`/questions`), detail pages, and unified search (`/search`) without authenticating.
3. **Restrict write actions to authenticated Students:** Uploading Course Materials, asking Questions, posting Answers, accepting Answers, and casting Votes require a verified Better Auth session (`requireAuth`) and preserve the caller's `studentVote` state on read endpoints (`optionalAuth`).
4. **Keep file handling predictable and self-contained in v1:** Enforce a 50 MB max file size and an explicit allowlist of extensions (`.pdf`, `.docx`, `.pptx`, `.png`, `.jpg`, `.jpeg`, `.webp`) and MIME types, stored on local disk (`LocalStorage`) with inline preview and attachment download endpoints.
5. **Maintain strict type, schema, and domain-language consistency:** Share all Zod validation schemas and TypeScript domain types in `@gibiverse/shared`, consume API endpoints through `@gibiverse/api-client`, and enforce canonical terminology from `GLOSSARY.md` (`pnpm check-glossary`).

## Core User Flow

1. **Landing and browsing (`/`):** A visitor opens `/` and sees recent Course Materials, recent Questions, and quick links to the Course Directory (`/courses`), Course Materials (`/course-materials`), Q&A (`/questions`), and Search (`/search`).
2. **Exploring by Course (`/courses` -> `/courses/[id]`):** The visitor filters Courses by `University`, `Department`, or text query, then opens a Course Details Hub (`/courses/[id]`) to view that Course's metadata alongside its Course Materials and Questions.
3. **Inspecting a Course Material (`/course-materials/[id]`):** The visitor opens a Course Material detail page to view its title, `Course Material Type`, `Academic Period`, and associated `Course`, preview supported files inline (`/api/course-materials/:id/preview`), or download the file (`/api/course-materials/:id/download`).
4. **Reading a Q&A thread (`/questions/[id]`):** The visitor opens a Question detail page to read the Question body, Vote score, Answers, and any `Accepted Answer` badge.
5. **Authenticating (`/sign-up` or `/sign-in`):** When an unauthenticated visitor navigates to `/course-materials/upload` or `/questions/ask` (or triggers a write action), `apps/web/proxy.ts` redirects them to `/sign-in`. They create an account at `/sign-up` (name, email, password) or sign in at `/sign-in` using email/password or Google OAuth; Better Auth sets a single-origin session cookie via `/api/auth/*`.
6. **Uploading a Course Material (`/course-materials/upload`):** A signed-in Student selects a `University`, selects a `Course` belonging to that `University`, enters a title, picks a `Course Material Type` (`exam`, `notes`, `slides`, `assignment`, `lab`, `other`), sets an `Academic Period` (`YYYY/YYYY semester 1|2` or `YYYY/YYYY summer`), attaches a valid file (<= 50 MB), and submits via multipart `POST /api/course-materials` with upload progress tracking. Upon success, they land on the new `/course-materials/[id]` page.
7. **Asking, answering, voting, and accepting (`/questions/ask` and `/questions/[id]`):**
   - A signed-in Student goes to `/questions/ask`, selects a `University` and `Course`, enters a title and body, and submits `POST /api/questions`.
   - Any signed-in Student can post an Answer on `/questions/[id]` (`POST /api/questions/:id/answers`) and upvote/downvote or toggle off their Vote on Questions or Answers (`POST /api/votes`).
   - Only the Student who authored the Question can mark or unmark an `Accepted Answer` (`POST /api/questions/:id/accept`).
8. **Searching (`/search`):** Any user queries `/search` with keywords and optional filters (`type`, `universityId`, `departmentId`, `courseId`, `courseMaterialType`, `sort`) to locate matching Course Materials and Questions.

## Features by Category

### Academic Course Directory

- Seeded hierarchy of `University` -> `Department` -> `Course` (`GET /api/academic/universities`, `GET /api/academic/departments`, `GET /api/academic/courses`, `GET /api/academic/courses/:id`).
- Course Directory page (`/courses`) with filtering by `University`, `Department`, and search query.
- Course Details Hub (`/courses/[id]`) displaying Course info, its Course Materials, and its Questions.

### Course Material Sharing

- Filterable Course Material catalog (`/course-materials`) by `Course Material Type`, `University`, `Department`, and `Course`.
- Authenticated upload flow (`/course-materials/upload`) with `University -> Course` selection, `Course Material Type`, `Academic Period`, and 50 MB / allowlisted file validation.
- Course Material detail page (`/course-materials/[id]`) with inline preview (PDF, DOCX, images, etc. via `/api/course-materials/:id/preview`) and file download (`/api/course-materials/:id/download`).

### Course-Scoped Q&A and Voting

- Filterable Question catalog (`/questions`, with `/qa` redirecting to `/questions`).
- Authenticated Question creation (`/questions/ask`) with `University -> Course` selection, title, and body.
- Question detail view (`/questions/[id]`) displaying Answers, `Accepted Answer` status, Vote scores, and per-user `studentVote` state.
- Transactional Vote casting/toggling (`+1` / `-1`) on both Questions and Answers (`POST /api/votes`).
- Question-author-only Accepted Answer selection (`POST /api/questions/:id/accept`).

### Overview & Search

- Home overview (`/`, `GET /api/overview`) surfacing recent Course Materials, recent Questions, and entry points into core workflows.
- Unified search (`/search`, `GET /api/search`) across Course Materials and Questions with facet filters and sort options.

### Authentication & Session Management

- Email/password sign-up (`/sign-up`) and sign-in (`/sign-in`), plus Google OAuth (`socialProviders.google` via `GoogleAuthButton`), powered by Better Auth mounted at `/api/auth/*`.
- Single-origin `/api/*` rewrite in `apps/web/next.config.ts` so browser cookies work seamlessly between Next.js and Hono.
- Route protection in `apps/web/proxy.ts` redirecting unauthenticated users away from `/course-materials/upload` and `/questions/ask`, and redirecting signed-in users away from `/sign-in` and `/sign-up`.
- Server-side cookie forwarding (`getServerClient`) so SSR pages render authenticated `studentVote` and session state on initial load.

## In Scope

- Single `Student` user account model via Better Auth (email/password and Google OAuth).
- Read-only seeded academic catalog (`University`, `Department`, `Course`).
- Course Material upload, metadata listing, filtering, inline preview, and download using `LocalStorage` (`./uploads`).
- Course-scoped Questions, flat Answers, `Accepted Answer` selection by the Question author, and `+1` / `-1` Votes on Questions and Answers.
- Unified search across Course Materials and Questions.
- Shared validation/types in `@gibiverse/shared`, typed RPC client in `@gibiverse/api-client`, and UI primitives in `@gibiverse/ui` (`@base-ui/react` + Tailwind).

## Out of Scope

Do **not** implement, scaffold, or add dependencies for any of the following in v1 unless a new ADR explicitly brings them into scope:

- **User-created academic entities:** Students cannot create, edit, or delete Universities, Departments, or Courses via the UI or API.
- **Role-based access control or moderation:** No admin, moderator, or instructor roles; no content reporting, flagging, or moderation queues.
- **Editing or deleting content:** No `PUT`, `PATCH`, or `DELETE` endpoints or UI flows for Course Materials, Questions, or Answers.
- **Course Material descriptions:** Course Materials have `title`, `courseMaterialType`, `academicPeriod`, `courseId`, and file metadata only — no separate description field (ADR 0005).
- **Separate year/semester fields:** Academic timing on Course Materials is stored in the single `academic_period` string, not separate `academic_year` and `semester` fields (ADR 0005).
- **Department picker in creation forms:** `/course-materials/upload` and `/questions/ask` use `University -> Course` selection without an intermediate Department selector (ADR 0005).
- **Voting on Course Materials:** Only Questions and Answers support Votes.
- **Nested comments or threaded replies:** Answers are flat responses to a Question; there are no comments on Answers or Course Materials.
- **Student profiles or social features:** No public Student profile pages, avatars, bio/major settings, reputation leaderboards, following, or notifications.
- **Cloud object storage or external caching:** `STORAGE_PROVIDER=s3` is intentionally unimplemented; no S3/R2 client, presigned upload URLs, Redis cache, or Next.js `cacheComponents` caching layer.
- **Additional OAuth / enterprise SSO / magic-link auth:** Email/password and Google OAuth via Better Auth only.
- **Disallowed tooling:** Do not introduce Radix UI (`asChild`) or Jest (`docs/code-standards.md`).

## Success Criteria

A change or v1 milestone is complete when all of the following are verifiable:

1. **Auth & route guards:**
   - Unauthenticated requests to `/course-materials/upload` or `/questions/ask` redirect to `/sign-in`.
   - Unauthenticated `POST` requests to `/api/course-materials`, `/api/questions`, `/api/questions/:id/answers`, `/api/questions/:id/accept`, or `/api/votes` return `401`.
   - A user can register at `/sign-up`, sign in at `/sign-in`, and remain authenticated across SSR page reloads.
2. **Academic browsing:**
   - Visitors on `/courses` can filter Courses by `University`, `Department`, and search text, and open `/courses/[id]` to view linked Course Materials and Questions.
3. **Course Material lifecycle:**
   - A signed-in Student can upload an allowlisted file (<= 50 MB) at `/course-materials/upload` and is redirected to `/course-materials/[id]`.
   - Invalid file types, oversized files (> 50 MB), or invalid `academicPeriod` values are rejected with `400`.
   - Visitors can view `/course-materials/[id]`, preview supported files via `/api/course-materials/:id/preview`, and download via `/api/course-materials/:id/download`.
4. **Q&A and Voting lifecycle:**
   - A signed-in Student can post a Question at `/questions/ask` and view it at `/questions/[id]`.
   - A signed-in Student can post an Answer and cast/toggle `+1` or `-1` Votes on Questions and Answers with accurate transactional score updates.
   - Only the Question author can mark/unmark an `Accepted Answer`; other Students receive a `403` error.
5. **Search & Overview:**
   - `/` displays recent Course Materials and Questions; `/search` returns accurate filtered results across both types.
6. **Automated checks & visual verification:**
   - `pnpm turbo lint typecheck format:check` passes with zero errors.
   - `pnpm check-glossary` passes with zero violations.
   - `pnpm test` (`test:unit` + `test:integration`) and `pnpm test:e2e` pass using Vitest, MSW, Testing Library, and Playwright (unit, jsdom component, MSW-mocked frontend integration, PostgreSQL API integration, and browser E2E tests).
   - UI changes are visually verified in a headless browser via `browser_eval` (`next-devtools` MCP) before requesting human review.
