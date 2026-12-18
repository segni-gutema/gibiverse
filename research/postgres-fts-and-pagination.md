# PostgreSQL 16 Full-Text Search & Pagination Strategies for Drizzle ORM and Neon

Research findings for **Gibiverse** (ticket `#133`, under Wayfinder map `#130`) covering PostgreSQL 16 Full-Text Search (FTS), `pg_trgm` matching for academic course codes, Drizzle ORM `1.0.0-rc.5` / `drizzle-kit` `1.0.0-rc.5` migrations, Neon Free runtime constraints, and pagination / URL-state strategies across `/search`, `/courses`, `/course-materials`, and `/questions`.

Every technical claim below is grounded in primary PostgreSQL 16, Drizzle ORM, Neon, and Next.js documentation plus direct inspection of the Gibiverse codebase.

---

## 1. Executive Summary & Recommendations

| Area | Recommendation | Primary Rationale |
| --- | --- | --- |
| **FTS Storage & Indexing** | Add `STORED` generated `tsvector` columns (`customType`) + `GIN` indexes on `course_material` and `question`; keep `course` indexed via `GIN (gin_trgm_ops)` + functional `text_pattern_ops` on `lower(code)`. | PostgreSQL generated columns are immutable and single-table only ([PostgreSQL 16 §5.3](https://www.postgresql.org/docs/16/ddl-generated-columns.html)), so `course.code`/`course.name` cannot be embedded in `question` or `course_material` generated columns. GIN outperforms GiST on read-heavy FTS with zero lossy rechecks ([PostgreSQL 16 §12.9](https://www.postgresql.org/docs/16/textsearch-indexes.html)). |
| **Migrations (`drizzle-kit` v1)** | Enable `pg_trgm` via `drizzle-kit generate --custom --name=enable-pg-trgm` (`CREATE EXTENSION IF NOT EXISTS pg_trgm;`) before schema migrations adding `.op("gin_trgm_ops")` indexes. | `drizzle-kit` does not auto-emit `CREATE EXTENSION` from TypeScript schema ([Drizzle Custom Migrations](https://orm.drizzle.team/docs/drizzle-kit-generate)); `.using("gin", col.op("gin_trgm_ops"))` is supported directly in Drizzle ([Drizzle Indexes](https://orm.drizzle.team/docs/indexes-constraints)). |
| **Query Parsing & Ranking** | Use `websearch_to_tsquery('english', q)` for natural-language fields (`title`, `body`, `course.name`) + `ts_rank(search_vector, tsq, 1)` (logarithmic length normalization). | `websearch_to_tsquery` never throws syntax errors on raw user input ([PostgreSQL 16 §12.3](https://www.postgresql.org/docs/16/textsearch-controls.html)); normalization flag `1` keeps long `Question` bodies from burying concise `Course Material` titles. |
| **Course Codes & Short Queries (`< 3` chars)** | Pre-lookup matching `course.id`s with tiered matching: `lower(course.code) LIKE lower(q) || '%'` (`text_pattern_ops` B-tree) for all lengths including 1–2 chars, plus `pg_trgm` (`ILIKE '%q%'` and `word_similarity` / `%`) when `length(q) >= 3`. | PostgreSQL's default parser splits `MATH-101` into `math` + signed integer `-101` ([PostgreSQL 16 §12.5](https://www.postgresql.org/docs/16/textsearch-parsers.html)), Snowball `'english'` strips stop-word course prefixes like `IS`/`IT` ([PostgreSQL 16 §12.6](https://www.postgresql.org/docs/16/textsearch-dictionaries.html)), and `pg_trgm` degrades under 3 chars ([PostgreSQL 16 pg_trgm](https://www.postgresql.org/docs/16/pgtrgm.html)). |
| **Neon Free Constraints** | Never use session-level `SET pg_trgm.similarity_threshold` on Neon `-pooler`; use explicit threshold predicates (`similarity(...) >= 0.35`) or transaction-scoped `SET LOCAL`. | Neon's PgBouncer pooler runs in transaction mode and rejects/bleeds session `SET` commands ([Neon Connection Pooling](https://neon.com/docs/connect/connection-pooling)). Scale-to-zero after 5 min cold-starts `shared_buffers` and Local File Cache ([Neon Scale to Zero](https://neon.com/docs/introduction/scale-to-zero)), making index-only / Bitmap scans critical. |
| **Pagination Strategy** | **Keyset (cursor)** for `/course-materials` (`newest`, future `most_viewed`/`most_downloaded`) and `/questions` (`newest`, `most_voted`, `unanswered`); **bounded `LIMIT/OFFSET` (`?page=`)** for `/courses` and relevance-sorted `/search`. | `OFFSET` computes and discards skipped rows ([PostgreSQL 16 §7.6](https://www.postgresql.org/docs/16/queries-limit.html)) and drifts on live votes/uploads. Keyset handles mutable feeds stably (using expanded `OR` predicates for mixed `ASC`/`DESC` sorts like `unanswered`), while bounded `?page=` fits low-cardinality `Course` directories and floating-point `ts_rank` search pages. |
| **`/search` Tab Counts & URL State** | Strip unused `user` joins from `count(*)` queries; fetch tab counts only on initial query / page 1 (optionally capped at `101` for `"100+"`); keep `q`, `type`, filters, `sort`, and `page` in Next.js `searchParams` (`await searchParams`), avoiding duplicate SSR + client fetches. | Eliminates redundant `count(*)` work on pagination and unnecessary joins on `question` counts; aligns with Next.js 16 `Promise` `searchParams` and avoids `useSearchParams` `<Suspense>` pitfalls ([Next.js `page.js`](https://nextjs.org/docs/app/api-reference/file-conventions/page), [`useSearchParams`](https://nextjs.org/docs/app/api-reference/functions/use-search-params)). |

---

## 2. Codebase Grounding (Current State)

Inspection of the Gibiverse repository establishes the baseline schema, dependencies, and query behavior:

- **Installed stack (`pnpm-workspace.yaml`, `apps/api/package.json`):**
  - `drizzle-orm@1.0.0-rc.5` and `drizzle-kit@1.0.0-rc.5` (Drizzle v1 RC, using timestamped migration directories in `apps/api/drizzle/<timestamp>_<name>/migration.sql` + `snapshot.json`, with `defineRelations` in `apps/api/src/db/index.ts`).
  - `pg@^8.23.1` with `new pg.Pool({ connectionString })` (`apps/api/src/db/index.ts`).
  - `next@16.4.6` (`apps/web`), `hono@^5.0.1` (`apps/api`).
- **Schema (`apps/api/src/db/schema/academic.ts`, `course-material.ts`, `question.ts`):**
  - `course`: `id`, `name`, `code` (`unique()`), `universityId`, `departmentId`, `createdAt`.
  - `course_material`: `id`, `title`, `courseId`, `userId`, `courseMaterialType`, `academicPeriod`, `filePath`, `fileName`, `mimeType`, `fileSize`, `createdAt`, `updatedAt`. (Note: no `viewCount` or `downloadCount` column currently exists.)
  - `question`: `id`, `title`, `body`, `courseId`, `userId`, `acceptedAnswerId`, `voteScore`, `answerCount`, `createdAt`, `updatedAt`. (Note: no `viewCount` column currently exists.)
  - Neither `course_material`, `question`, nor `course` currently has `tsvector` columns, GIN indexes, or trigram indexes.
- **Search (`apps/api/src/modules/search/index.ts`):**
  - `searchMaterials`, `searchQuestions`, and `searchCourses` use `ilike(..., '%query%')` across `courseMaterial.title`, `question.title`, `question.body`, `course.name`, and `course.code`.
  - `searchAll` runs 3 parallel `count(*)` queries (`totalMaterialsRows`, `totalQuestionsRows`, `totalCoursesRows`) using unfiltered base predicates (lines 250–267) — notably, the `question` count query performs an unnecessary `innerJoin(studentTable, ...)` even though `studentTable` is not referenced in `questionBase`.
  - None of the search or catalog queries apply SQL `LIMIT` or `OFFSET` (`searchAll` fetches all rows and calls `.slice(0, 6)` in JavaScript for `type === "all"`).
- **Catalogs & Sorts (`packages/shared/src/types/qa.ts`, `packages/shared/src/types/search.ts`, `apps/api/src/modules/qa/index.ts`, `academic/index.ts`, `course-materials/index.ts`):**
  - `QUESTION_SORT_OPTIONS`: `"newest" | "most_voted" | "unanswered"` (`unanswered` currently orders by `asc(question.answerCount), desc(question.createdAt)` without a `WHERE answer_count = 0` filter).
  - `COURSE_SORT_OPTIONS`: `"code-asc" | "materials-desc" | "qa-desc"`, where `materialsCountSql` and `questionsCountSql` are correlated scalar subqueries on `course`.
  - `apps/web/app/search/page.tsx` reads `await searchParams` in the Server Component and syncs URL updates via `buildSearchPageUrl` + `router.replace`. By contrast, `/course-materials` and `/questions` use `useFilteredCatalog` (local React state only), and `/courses` (`CourseDirectoryClient`) filters and sorts all courses in-memory on the client.

---

## 3. Question 1: Generated `tsvector` Columns & GIN Indexes in PostgreSQL 16 + Drizzle ORM

### 3.1 PostgreSQL 16 Generated Column Rules & Schema Impact

In PostgreSQL 16, generated columns (`GENERATED ALWAYS AS (generation_expr) STORED`) are always physically stored on disk (`VIRTUAL` is not supported in PostgreSQL 16) and are automatically recomputed by PostgreSQL on every `INSERT` and `UPDATE` ([PostgreSQL 16 §5.3 Generated Columns](https://www.postgresql.org/docs/16/ddl-generated-columns.html)). Crucially, PostgreSQL enforces three strict rules on `generation_expr`:

1. **Same-row scope only:** The expression may reference only regular columns of the **same table** — it cannot use subqueries, joins, or other generated columns ([PostgreSQL 16 §5.3](https://www.postgresql.org/docs/16/ddl-generated-columns.html)).
   - **Impact on Gibiverse:** `question.search_vector` can combine `question.title` and `question.body`, and `course_material.search_vector` can index `course_material.title` (and optionally `academic_period` / `course_material_type`), **but neither generated column can include `course.code` or `course.name`**. Joining `course` at query time remains necessary unless `course.code` were denormalized into `question`/`course_material` via triggers (which violates normalization and adds write complexity).
2. **Strict `IMMUTABLE` functions only:** Calling `to_tsvector(text)` with a single argument depends on the mutable `default_text_search_config` GUC and is rejected by PostgreSQL; you **must** pass an explicit `regconfig` literal such as `'english'` (`to_tsvector('english', ...)`), which is `IMMUTABLE` ([PostgreSQL 16 §12.2 Tables and Indexes](https://www.postgresql.org/docs/16/textsearch-tables.html)).
3. **Null-safe concatenation:** Always wrap nullable or potentially concatenated text expressions with `coalesce(col, '')` before `||`, because `NULL || 'text'` evaluates to `NULL` and wipes out the entire `tsvector` ([PostgreSQL 16 §12.2](https://www.postgresql.org/docs/16/textsearch-tables.html)).

**Generated Column vs. Expression GIN Index:**
- Both `CREATE INDEX ... ON t USING gin (search_vector)` (on a `STORED` generated column) and `CREATE INDEX ... ON t USING gin (to_tsvector('english', ...))` avoid runtime tokenization during index lookup ([PostgreSQL 16 §12.2](https://www.postgresql.org/docs/16/textsearch-tables.html)).
- **Why `STORED` generated `tsvector` wins for Gibiverse:** When scoring results with `ts_rank(search_vector, query)` or filtering combined predicates, a `STORED` column avoids re-parsing `question.body` and `question.title` per candidate row during ranking and guarantees the query's `tsvector` expression can never drift from the indexed expression ([PostgreSQL 16 §12.2](https://www.postgresql.org/docs/16/textsearch-tables.html), [Drizzle FTS Guide](https://orm.drizzle.team/docs/guides/postgresql-full-text-search)). The trade-off is extra tuple storage on disk (typically modest on text-only `title`/`body`), which matters within Neon Free's 1 GB storage cap only at tens of thousands of long Q&A threads.

### 3.2 GIN vs. GiST & Neon Free Operational Profile

- **Choose GIN (`USING gin`) over GiST (`USING gist`):** GIN stores an exact inverted index mapping each lexeme to a compressed posting list/tree of tuple IDs, whereas GiST stores a lossy fixed-width signature bitmap that produces false positives requiring heap rechecks ([PostgreSQL 16 §12.9 Preferred Index Types](https://www.postgresql.org/docs/16/textsearch-indexes.html)). GIN lookups are roughly 3x faster than GiST and yield exact bitmap matches.
- **Write overhead & `fastupdate`:** GIN enables `fastupdate = on` by default, buffering new lexeme entries in an unsorted pending list up to `gin_pending_list_limit` (default `4MB`) before bulk-merging into the main GIN tree ([PostgreSQL 16 §12.9](https://www.postgresql.org/docs/16/textsearch-indexes.html)). For Gibiverse's read-heavy catalog/search workload with moderate upload/question write rates, the defaults (`fastupdate = on`, `gin_pending_list_limit = 4MB`) are ideal.
- **Neon Free constraints:**
  - **Storage & Compute:** Neon Free provides **1 GB of Postgres storage per project**, **100 Compute Unit (CU)-hours/month**, autoscaling up to **2 CU (~8 GB RAM)**, **5 GB/month public egress**, and automatic **scale-to-zero after 5 minutes of inactivity** ([Neon Plans](https://neon.com/docs/introduction/plans)).
  - **Cold cache after scale-to-zero:** Standard Neon autoscaling computes keep Postgres `shared_buffers` fixed at ~128 MB and extend memory caching via an NVMe-backed **Local File Cache (LFC)** up to 75% of compute RAM ([Neon Local File Cache](https://neon.com/docs/guides/local-file-cache)). After a 5-minute idle suspension, both `shared_buffers` and LFC are cold, so the first FTS query fetches index pages from Neon's disaggregated Pageserver in a few hundred milliseconds ([Neon Scale to Zero](https://neon.com/docs/introduction/scale-to-zero)). Keeping GIN indexes compact (avoiding redundant indexes on unused fields) directly reduces cold-wake page fetches.

### 3.3 Drizzle ORM `1.0.0-rc.5` Schema & `drizzle-kit` Migration Workflow

Drizzle ORM represents `tsvector` using `customType` from `drizzle-orm/pg-core` paired with `.generatedAlwaysAs(...)` (PostgreSQL generated columns default to `STORED` in Drizzle) and `.using("gin", ...)` ([Drizzle Generated Columns](https://orm.drizzle.team/docs/generated-columns), [Drizzle FTS Guide](https://orm.drizzle.team/docs/guides/postgresql-full-text-search), [Drizzle Indexes](https://orm.drizzle.team/docs/indexes-constraints)):

```ts
// apps/api/src/db/schema/search-types.ts
import { customType } from "drizzle-orm/pg-core"

export const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector"
  },
})
```

```ts
// Example: question table in apps/api/src/db/schema/question.ts
import { type SQL, sql } from "drizzle-orm"
import { index, pgTable, text, ... } from "drizzle-orm/pg-core"
import { tsvector } from "./search-types.js"

export const question = pgTable(
  "question",
  {
    // ...existing columns
    searchVector: tsvector("search_vector")
      .notNull()
      .generatedAlwaysAs(
        (): SQL =>
          sql`setweight(to_tsvector('english', coalesce(${question.title}, '')), 'A') || setweight(to_tsvector('english', coalesce(${question.body}, '')), 'B')`
      ),
  },
  (t) => [index("question_search_vector_gin_idx").using("gin", t.searchVector)]
)
```

For `course` trigram and prefix indexes (`drizzle-orm` supports `.op("gin_trgm_ops")` and operator classes since `0.31.0`, [Drizzle Indexes](https://orm.drizzle.team/docs/indexes-constraints)):

```ts
// Example: course table in apps/api/src/db/schema/academic.ts
(t) => [
  index("course_code_trgm_gin_idx").using("gin", t.code.op("gin_trgm_ops")),
  index("course_name_trgm_gin_idx").using("gin", t.name.op("gin_trgm_ops")),
  // Functional B-tree prefix index for case-insensitive 1-2 char course code prefixes
  index("course_code_lower_prefix_idx").on(sql`lower(${t.code}) text_pattern_ops`),
]
```

**Required `drizzle-kit` `1.0.0-rc.5` migration workflow:**
1. **Drizzle v1 folder layout:** `drizzle-kit@1.0.0-rc.5` stores each migration in `apps/api/drizzle/<timestamp>_<name>/migration.sql` + `snapshot.json` without `meta/_journal.json` ([Drizzle v1 Upgrade](https://orm.drizzle.team/docs/upgrade-v1)).
2. **Custom migration for `pg_trgm` FIRST:** `drizzle-kit` does **not** emit `CREATE EXTENSION` statements from TypeScript schema definitions ([Drizzle Custom Migrations](https://orm.drizzle.team/docs/drizzle-kit-generate)). Run:
   ```bash
   pnpm --filter @gibiverse/api exec drizzle-kit generate --custom --name=enable-pg-trgm
   ```
   and write:
   ```sql
   CREATE EXTENSION IF NOT EXISTS pg_trgm;
   ```
   Note: `pg_trgm` is natively supported on Neon ([Neon `pg_trgm`](https://neon.com/docs/extensions/pg_trgm)) and creates functions/operator classes rather than `public` tables, so `extensionsFilters` in `drizzle.config.ts` (currently supporting `"postgis"`, [Drizzle Config File](https://orm.drizzle.team/docs/drizzle-config-file)) is not needed.
3. **Generate & verify schema migration:** Run `pnpm --filter @gibiverse/api db:generate` (`drizzle-kit generate --output json`) **after** the custom extension migration so `CREATE EXTENSION` executes before `USING gin (... gin_trgm_ops)` and `GENERATED ALWAYS AS (...) STORED`.
4. **Migration caveat for generated columns:** PostgreSQL does not support altering a generated column's expression in place; changing `search_vector`'s expression later requires dropping and re-adding the column (`ALTER TABLE ... DROP COLUMN` / `ADD COLUMN`), and expression formatting differences in `sql` tags can cause `drizzle-kit` snapshot diffs if parenthesization changes ([Drizzle Generated Columns](https://orm.drizzle.team/docs/generated-columns)). Keep generated expressions stable and inspect generated `migration.sql` before applying `drizzle-kit migrate`.

---

## 4. Question 2: Combining English FTS Stemming with Academic Course Codes (`CS201`, `MATH-101`) & Short Queries

### 4.1 Why `'english'` FTS Alone Breaks on Course Codes and Short Queries

Three PostgreSQL 16 tokenizer/dictionary behaviors directly affect Gibiverse's academic search:

1. **Hyphenated course codes (`MATH-101`):** PostgreSQL's default parser (`pg_catalog.default`) recognizes 23 token types ([PostgreSQL 16 §12.5 Parsers](https://www.postgresql.org/docs/16/textsearch-parsers.html)). When a hyphen directly precedes digits (as in `MATH-101` or `CS-201`), the parser treats `-101` as a signed integer token (`int`) rather than an unsigned number (`uint`) or hyphenated word part (`hword_asciipart`) — so searching `101` can fail to match `-101` in `tsvector`.
2. **English stop words swallow short department codes:** The Snowball `'english'` dictionary discards stop words such as `"is"`, `"it"`, `"in"`, `"at"`, `"or"`, `"as"` ([PostgreSQL 16 §12.6 Dictionaries](https://www.postgresql.org/docs/16/textsearch-dictionaries.html)). A student searching `"IS"` (Information Systems) or `"IT"` (Information Technology) against an `'english'` `tsvector` gets an empty `tsquery` and zero matches.
3. **`websearch_to_tsquery` strips `:*` prefix wildcards:** `websearch_to_tsquery('english', q)` safely parses phrases (`"binary tree"`), exclusions (`-midterm`), `OR`, and implicit `AND` without ever raising syntax errors on punctuation ([PostgreSQL 16 §12.3](https://www.postgresql.org/docs/16/textsearch-controls.html)), **but** ignores `:*` prefix operators (treating `*` as punctuation).

### 4.2 `ts_rank` vs. `ts_rank_cd` and Normalization

| Function | Algorithm | Normalization Bitmask (`1`, `2`, `4`, `8`, `16`, `32`) | Fit for Gibiverse |
| --- | --- | --- | --- |
| `ts_rank(vector, query, norm)` | Scores matching lexeme frequency and `setweight` (`A`..`D`) ([PostgreSQL 16 §12.3](https://www.postgresql.org/docs/16/textsearch-controls.html)). | Bit `1`: divides by `1 + log(doc_length)` (`2` linear length; `8`/`16` unique words; `32` scales output to `[0, 1)` without altering rank order) ([PostgreSQL 16 §12.3](https://www.postgresql.org/docs/16/textsearch-controls.html)). | **Recommended (`norm = 1`)** for both `course_material` (short titles) and `question` (`A` title + `B` body) so long `Question` bodies do not unfairly outrank concise `Question` titles. |
| `ts_rank_cd(vector, query, norm)` | Cover density ranking based on proximity of matching query terms ([PostgreSQL 16 §12.3](https://www.postgresql.org/docs/16/textsearch-controls.html)). | Supports bit `4` (mean harmonic distance between extents) in addition to `1`/`2`/`8`/`16`/`32` ([PostgreSQL 16 §12.3](https://www.postgresql.org/docs/16/textsearch-controls.html)). | Less consistent across short `Course Material` titles or single-word queries; neither `ts_rank` nor `ts_rank_cd` uses corpus-wide IDF ([PostgreSQL 16 §12.3](https://www.postgresql.org/docs/16/textsearch-controls.html)). |

### 4.3 `pg_trgm` Limits (`< 3` Chars), `text_pattern_ops`, and Hybrid Query Design

In `pg_trgm`, PostgreSQL pads words with two leading spaces and one trailing space and extracts 3-character trigrams ([PostgreSQL 16 `pg_trgm`](https://www.postgresql.org/docs/16/pgtrgm.html)):
- **Strings `< 3` characters:** Queries like `"CS"`, `"AI"`, `"IT"`, or `"2"` produce too few trigrams for discriminative filtering; `%` / `<%` (`word_similarity`) can miss matches or return noisy scores, and `ILIKE '%a%'` on `gin_trgm_ops` may fall back to slow scans ([PostgreSQL 16 `pg_trgm`](https://www.postgresql.org/docs/16/pgtrgm.html)).
- **`text_pattern_ops` for anchored prefixes:** Under non-`C` locales (like `en_US.UTF-8` on Neon), standard B-tree indexes do **not** accelerate `LIKE 'prefix%'` ([PostgreSQL 16 §11.10 Operator Classes](https://www.postgresql.org/docs/16/indexes-opclass.html)). Adding a functional B-tree index `ON course (lower(code) text_pattern_ops)` makes `lower(course.code) LIKE lower($prefix) || '%'` index-backed even for **1–2 character** course prefixes (`"C"`, `"CS"`, `"IT"`).

**Recommended Hybrid Search Architecture for Gibiverse:**

1. **Tiered `Course` matching (handles `CS201`, `MATH-101`, `"CS"`, `"101"`, and typos like `"MTH-101"`):**
   - Always include exact/prefix match: `lower(course.code) LIKE lower(q) || '%'` (B-tree `text_pattern_ops` — instant for 1+ chars) and/or `course.search_vector @@ websearch_to_tsquery('english', q)` (if adding `tsvector` on `course.name`).
   - When `length(trimmedQuery) >= 3`: also enable `course.code ILIKE '%' || q || '%'` (for `"101"` inside `"MATH-101"`), `course.name ILIKE '%' || q || '%'`, and `course.code <% q` (`word_similarity`) backed by `gin_trgm_ops`.
   - Score `Course` matches cleanly: exact `lower(code) = lower(q)` (boost `3.0`) > prefix `lower(code) LIKE lower(q) || '%'` (boost `2.0`) > `similarity(code, q)` / `word_similarity(q, name)`.
2. **Avoid cross-table `OR` planner traps on `course_material` & `question`:**
   - Writing `WHERE question.search_vector @@ tsq OR course.code ILIKE '%q%'` across a `JOIN` prevents PostgreSQL from using a single GIN index scan on `question` and often degrades into a nested-loop or sequential scan.
   - Instead, pre-resolve matching `course.id`s first (as a small `SELECT id FROM course WHERE ...` query or CTE — `course` is a small seeded catalog!) and filter `question` / `course_material` with:
     ```sql
     WHERE question.search_vector @@ tsq
        OR question.course_id = ANY($matchingCourseIds)
     ```
     Because both predicates are on the **same table** (`question` or `course_material`), PostgreSQL can combine the `GIN` index (`search_vector`) and the `B-tree` index (`course_id`) via a fast **BitmapOr** scan!
   - Optional prefix FTS boost for partial words (`>= 3` chars, single token): `to_tsquery('simple', regexp_replace(q, '[^a-zA-Z0-9]+', '', 'g') || ':*')` for typeahead-style title prefixes when `websearch_to_tsquery` returns empty.
3. **Neon `-pooler` compatibility for `pg_trgm` thresholds:**
   - Neon's `-pooler` endpoint runs PgBouncer in **transaction mode**, where session-level `SET pg_trgm.similarity_threshold = ...` or `SELECT set_limit(...)` is unsupported and unsafe ([Neon Connection Pooling](https://neon.com/docs/connect/connection-pooling)).
   - Either keep the default `0.3` threshold ([PostgreSQL 16 `pg_trgm`](https://www.postgresql.org/docs/16/pgtrgm.html)), filter explicitly with `AND similarity(col, q) >= 0.35` alongside `%` / `<%`, or run `SET LOCAL pg_trgm.similarity_threshold = ...` strictly inside a `db.transaction(...)` block.

---

## 5. Question 3: Pagination, `/search` Tab Counts, and Next.js App Router URL State

### 5.1 Cursor (Keyset) vs. Offset Pagination Trade-offs

PostgreSQL `OFFSET N` must still compute and scan all `N` skipped rows inside the server before discarding them ([PostgreSQL 16 §7.6 LIMIT and OFFSET](https://www.postgresql.org/docs/16/queries-limit.html)). Additionally, when rows are inserted or votes/counts change between page loads, `OFFSET` produces duplicate or skipped items ([Drizzle Cursor Pagination](https://orm.drizzle.team/docs/guides/cursor-based-pagination), [Drizzle Offset Pagination](https://orm.drizzle.team/docs/guides/limit-offset-pagination)).

| Route / Endpoint | Sort Modes | Recommended Pagination | Index & Predicate Notes |
| --- | --- | --- | --- |
| **`/course-materials`** (`GET /api/course-materials`) | `newest` (current); future `most_viewed`, `most_downloaded` | **Cursor (Keyset)** (`limit` + opaque `cursor`, fetch `limit + 1` to compute `hasMore`) | `newest`: `(created_at DESC, id DESC)`. If `viewCount` or `downloadCount` are added later, keyset on `(view_count DESC, created_at DESC, id DESC)` / `(download_count DESC, created_at DESC, id DESC)`. |
| **`/questions`** (`GET /api/questions`) | `newest`, `most_voted`, `unanswered` | **Cursor (Keyset)** (`limit` + opaque `cursor`) | `newest`: `(created_at DESC, id DESC)`. `most_voted`: `(vote_score DESC, created_at DESC, id DESC)`. `unanswered`: `(answer_count ASC, created_at DESC, id DESC)` (or partial index `WHERE answer_count = 0` if `unanswered` is tightened to 0-answer filter). |
| **`/courses`** (`GET /api/academic/courses`) | `code-asc`, `materials-desc`, `qa-desc` | **Bounded `LIMIT/OFFSET` (`?page=`)** or **Keyset** (low priority while catalog is `< 500` courses) | Seeded `Course` catalog per `University` is small and rarely mutates; `materials-desc` and `qa-desc` sort on correlated subqueries (`materialsCountSql`, `questionsCountSql` in `apps/api/src/modules/academic/index.ts`), which cannot use a table index without denormalized counters. Bounded `?page=` keeps UI page numbers simple. |
| **`/search`** (`GET /api/search`) | Relevance (`ts_rank` + course-code boost), `newest`, `most_voted`, `unanswered`, `code-asc`, `materials-desc`, `qa-desc` | **Bounded `LIMIT/OFFSET` (`?page=`, capped e.g. `limit=20`, `maxPage=50`)** for relevance/course-count sorts; optional **Cursor** on single-tab chronological sorts | Relevance uses floating-point `ts_rank` + trigram/course-match boosts, making compound cursors brittle and sensitive to tie-breaking; capping `OFFSET` (e.g. `<= 1000` rows) avoids deep-offset degradation while preserving shareable `?page=2` URLs. |

#### Critical PostgreSQL Keyset Implementation Detail: Mixed `ASC`/`DESC` Sorts
Row-wise tuple comparisons `(a, b) < (v1, v2)` ([PostgreSQL 16 §9.24 Row and Array Comparisons](https://www.postgresql.org/docs/16/functions-comparisons.html)) only use a composite B-tree index cleanly when **all columns share the same sort direction** (`ASC` or `DESC`). For mixed-direction sorts like `unanswered` (`answer_count ASC, created_at DESC, id DESC`), `(answer_count, created_at, id) > ($1, $2, $3)` is **wrong** (it compares `created_at > $2` instead of `< $2`) and will miss the `(answer_count ASC, created_at DESC, id DESC)` index.

Instead, expand mixed-direction keyset predicates explicitly in Drizzle ([Drizzle Cursor Pagination](https://orm.drizzle.team/docs/guides/cursor-based-pagination)):

```ts
// For ORDER BY answer_count ASC, created_at DESC, id DESC
or(
  gt(question.answerCount, cursor.answerCount),
  and(
    eq(question.answerCount, cursor.answerCount),
    or(
      lt(question.createdAt, cursor.createdAt),
      and(eq(question.createdAt, cursor.createdAt), lt(question.id, cursor.id))
    )
  )
)
```

With matching composite B-tree indexes (e.g., `(answer_count ASC, created_at DESC, id DESC)` and `(vote_score DESC, created_at DESC, id DESC)`), PostgreSQL performs an index-ordered scan stopping at `LIMIT + 1` rows.

### 5.2 `/search` Tab Counts (`counts: { all, courseMaterials, questions, courses }`)

In `apps/api/src/modules/search/index.ts`, `searchAll` currently executes three separate `count(*)` queries on every request:
1. **Immediate win — drop unnecessary joins in count queries:** `searchQuestions` count (lines 258–262) joins `studentTable` (`user`) even though `questionBase` only uses `question` and `course`. Removing unused joins reduces I/O and lock/buffer footprint on Neon Free.
2. **Do not recount on page `> 1` / Load More:** Tab badge counts depend only on `q` (and active cross-tab scope if counts ever become filtered), not on `page` or `cursor`. When paginating within a tab (`page > 1` or `cursor` provided), skip the 3 count queries (`includeCounts = false`).
3. **Why NOT `COUNT(*) OVER()` or `pg_class.reltuples`:**
   - `pg_class.reltuples` is a whole-table planner estimate and does not reflect `WHERE` search predicates.
   - `COUNT(*) OVER()` forces PostgreSQL to materialize all matching rows for the active tab (defeating early `LIMIT` stop) and still cannot supply counts for the other two inactive tabs on `/search`.
4. **Capped counts for scale (`LIMIT 101` -> `"100+"`):** Once tables grow beyond tens of thousands of rows on Neon Free (`128 MB` `shared_buffers`), counting 50,000 matches for a broad query like `"exam"` scans thousands of heap/visibility pages. Wrapping each count query in `SELECT count(*)::int FROM (SELECT 1 FROM ... WHERE ... LIMIT 101) sub` caps worst-case work at 101 rows per tab while displaying exact counts `0–100` and `"100+"` above.

### 5.3 Next.js 16 App Router URL Search-Param Ergonomics

- **Server Component `await searchParams`:** In Next.js 16 (`next@16.4.6`), `page.tsx` receives `searchParams` as a `Promise` ([Next.js `page.js`](https://nextjs.org/docs/app/api-reference/file-conventions/page)). `apps/web/app/search/page.tsx` already follows this (`await searchParams`), and `/courses/page.tsx`, `/course-materials/page.tsx`, and `/questions/page.tsx` should adopt the same pattern so filtered/sorted catalog URLs (e.g., `/questions?sort=most_voted&courseId=...&cursor=...` or `?page=2`) SSR accurately and remain bookmarkable.
- **`useSearchParams()` + `<Suspense>` rule:** Any Client Component calling `useSearchParams()` must sit inside a `<Suspense>` boundary to avoid Next.js production build errors (*"Missing Suspense boundary with useSearchParams"*) ([Next.js `useSearchParams`](https://nextjs.org/docs/app/api-reference/functions/use-search-params)). Passing parsed `initialFilters` and `initialData` from the `async` Server Component (`page.tsx`) avoids needing `useSearchParams()` in the catalog client components altogether.
- **Avoid double-fetching on Neon Free (`router.replace` vs. `window.history.replaceState`):**
  - `router.replace(nextUrl, { scroll: false })` updates Next.js's router state and triggers an RSC re-render of `page.tsx` (which calls `getServerClient()` against `apps/api`) ([Next.js `useSearchParams`](https://nextjs.org/docs/app/api-reference/functions/use-search-params)).
  - If a Client Component *also* runs a client-side `fetch` in `useEffect` (like `useFilteredCatalog`) **and** calls `router.replace`, every filter click fires **two** API hits (one client XHR + one RSC SSR fetch), wasting Neon Free compute/CU-hours.
  - **Recommended pattern:** Pick a single data owner per route:
    - **Pattern A (RSC-driven, simplest for `/search` and `?page=` catalogs):** Filter/sort/page changes call `router.replace(nextUrl, { scroll: false })` (or `router.push` for `?page=` history back-button support); `page.tsx` re-fetches on the server and streams updated props (with `React.useTransition` for pending UI). No duplicate client fetch.
    - **Pattern B (Client-driven "Load More" cursor):** Initial page 1 is SSR'd via `await searchParams` in `page.tsx`; filter changes sync the URL cleanly using `window.history.replaceState(null, "", nextUrl)` (no redundant RSC round-trip) while client state appends cursor pages from `/api/...`.

---

## 6. Primary Sources

1. PostgreSQL 16 Documentation — *5.3. Generated Columns*: https://www.postgresql.org/docs/16/ddl-generated-columns.html
2. PostgreSQL 16 Documentation — *12.2. Tables and Indexes*: https://www.postgresql.org/docs/16/textsearch-tables.html
3. PostgreSQL 16 Documentation — *12.3. Controlling Text Search* (`websearch_to_tsquery`, `setweight`, `ts_rank`, `ts_rank_cd`, normalization bitmask): https://www.postgresql.org/docs/16/textsearch-controls.html
4. PostgreSQL 16 Documentation — *12.5. Parsers*: https://www.postgresql.org/docs/16/textsearch-parsers.html
5. PostgreSQL 16 Documentation — *12.6. Dictionaries*: https://www.postgresql.org/docs/16/textsearch-dictionaries.html
6. PostgreSQL 16 Documentation — *12.9. Preferred Index Types for Text Search* (`GIN` vs `GiST`, `fastupdate`, `gin_pending_list_limit`): https://www.postgresql.org/docs/16/textsearch-indexes.html
7. PostgreSQL 16 Documentation — *F.35. `pg_trgm`*: https://www.postgresql.org/docs/16/pgtrgm.html
8. PostgreSQL 16 Documentation — *11.10. Operator Classes and Operator Families* (`text_pattern_ops`): https://www.postgresql.org/docs/16/indexes-opclass.html
9. PostgreSQL 16 Documentation — *7.6. `LIMIT` and `OFFSET`*: https://www.postgresql.org/docs/16/queries-limit.html
10. PostgreSQL 16 Documentation — *9.24. Row and Array Comparisons*: https://www.postgresql.org/docs/16/functions-comparisons.html
11. Drizzle ORM — *Generated Columns*: https://orm.drizzle.team/docs/generated-columns
12. Drizzle ORM — *PostgreSQL Full-Text Search Guide*: https://orm.drizzle.team/docs/guides/postgresql-full-text-search
13. Drizzle ORM — *Indexes & Constraints* (`.using("gin", ...)`, `.op("gin_trgm_ops")`): https://orm.drizzle.team/docs/indexes-constraints
14. Drizzle ORM — *`drizzle-kit generate`* (`--custom`, `--name`): https://orm.drizzle.team/docs/drizzle-kit-generate
15. Drizzle ORM — *Upgrade to v1*: https://orm.drizzle.team/docs/upgrade-v1
16. Drizzle ORM — *`drizzle.config.ts` (`extensionsFilters`)*: https://orm.drizzle.team/docs/drizzle-config-file
17. Drizzle ORM — *Cursor-Based Pagination Guide*: https://orm.drizzle.team/docs/guides/cursor-based-pagination
18. Drizzle ORM — *Limit/Offset Pagination Guide*: https://orm.drizzle.team/docs/guides/limit-offset-pagination
19. Neon Documentation — *Neon Plans (Free Plan)*: https://neon.com/docs/introduction/plans
20. Neon Documentation — *`pg_trgm` Extension*: https://neon.com/docs/extensions/pg_trgm
21. Neon Documentation — *Connection Pooling* (PgBouncer transaction mode & `SET`/`SET LOCAL`): https://neon.com/docs/connect/connection-pooling
22. Neon Documentation — *Scale to Zero*: https://neon.com/docs/introduction/scale-to-zero
23. Neon Documentation — *Local File Cache (LFC)*: https://neon.com/docs/guides/local-file-cache
24. Next.js Documentation — *`page.js` (`searchParams`)*: https://nextjs.org/docs/app/api-reference/file-conventions/page
25. Next.js Documentation — *`useSearchParams` (`<Suspense>`, `router.replace`, `window.history.replaceState`)*: https://nextjs.org/docs/app/api-reference/functions/use-search-params
