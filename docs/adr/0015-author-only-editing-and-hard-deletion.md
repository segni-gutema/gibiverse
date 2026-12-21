# Author-only editing, hard deletion, and `editedAt`

Date: 2026-12-21
Status: Accepted

## Context

v1 content was immutable: no update or delete endpoints or UI. v2 adds author editing and deletion for **Course Material**s, **Question**s, and **Answer**s across detail pages and `/dashboard`, aligned with presigned storage (ADR 0012), Accepted Answer semantics, and the private dashboard (ADR 0010). Locked in [Decide content edit and delete rules for Course Materials, Questions, and Answers](https://github.com/segni-gutema/gibiverse/issues/140).

## Decision

- **Hard delete only in v2, DB-first with best-effort storage cleanup:** Author deletion permanently removes the DB row inside a transaction (`RETURNING file_path` for **Course Material**; collect associated **Attachment** keys for Q&A, ADR 0016). After commit, call `StorageProvider.delete(key)` in `try/catch`; on failure log a structured error (entity ID + storage key) while still returning `204`. Already-issued 15-minute presigned URLs remain valid until their TTL or immediate object removal. Soft-delete columns (`deletedAt`) wait for moderation/admin; account deletion still anonymizes and preserves contributions (ADR 0010).
- **Entity edit rules:**
  - **Course Material:** metadata-only edits (`title`, `courseMaterialType`, `academicPeriod`, `courseId`); the binary (`filePath`, `fileName`, `mimeType`, `fileSize`) is immutable (delete and re-upload to replace). Delete allowed anytime by the author.
  - **Question:** author may edit `title`, `body`, and `courseId` anytime, including after **Answer**s or an **Accepted Answer** exist. Delete is blocked while `answerCount > 0` (including when the only Answer is the author's own) via a `FOR UPDATE` transaction on the question returning `409 Conflict`.
  - **Answer:** author may edit `body` anytime (even when accepted; accepted status is preserved). Delete is allowed anytime (including an Accepted Answer) inside a transaction that locks the parent question (`FOR UPDATE`), deletes the answer (clearing `question.acceptedAnswerId` via `ON DELETE SET NULL`), and decrements `question.answerCount`.
- **Strict author-only authorization:** Mutations require `row.userId === user.id`. Non-authors and anonymized `Deleted User` rows (`userId = NULL`) receive `403 Forbidden`; there is no `Moderator`/`Admin` override in v2.
- **Explicit `editedAt` timestamp:** Add nullable `editedAt` columns to `course_material`, `question`, and `answer`, separate from `updatedAt` (Drizzle `.$onUpdate()` bumps `question.updatedAt` on `answerCount`/`acceptedAnswerId` changes). Set `editedAt = new Date()` only when a content edit actually changes normalized stored values; leave it untouched on no-op saves, counter increments, acceptance toggles, and migrations. Display a subtle `"Edited <date>"` indicator when non-null; no edit history/revisions table.
- **REST contract:** Add `"conflict"` (`409`) to `ErrorCode` / `statusFor` in `apps/api/src/lib/result.ts`. All routes use `requireAuth` and accept partial `PATCH` JSON payloads (at least one editable field, reusing `@gibiverse/shared/validation` schemas, verifying the Course exists when `courseId` changes):
  - `PATCH /api/course-materials/:id` -> `200` updated item (`400` / `403` / `404`)
  - `DELETE /api/course-materials/:id` -> `204` (`403` / `404`)
  - `PATCH /api/questions/:id` -> `200` updated item (`400` / `403` / `404`)
  - `DELETE /api/questions/:id` -> `204` (`403` / `404` / `409`)
  - `PATCH /api/questions/:id/answers/:answerId` -> `200` updated item (`400` / `403` / `404`, verifying `answer.questionId === questionId`)
  - `DELETE /api/questions/:id/answers/:answerId` -> `204` (`403` / `404`)
  - Updates to `title`, `body`, and `courseId` stay indexed through the generated `STORED` `tsvector` columns (ADR 0011).
- **UI interaction rules:** Edit forms use `@gibiverse/ui` `Dialog` modals for Course Material (metadata plus `University -> Course` picker, noting the file cannot be replaced) and Question (`title`, `body`, `University -> Course` picker) across detail pages and `/dashboard`; Answer edits use inline editing on `/questions/[id]` and a `Dialog` from `/dashboard`. Deletes always use a destructive confirmation `Dialog` (never `window.confirm`), warning when deleting an Accepted Answer that it clears the Question's Accepted Answer. Blocked Question delete shows a disabled Delete button with helper copy/tooltip `"Cannot delete a question that has answers"`. Post-delete navigation redirects to `/course-materials` or `/questions` from detail pages, and removes the row while decrementing the personal count in place on `/dashboard`.

## Consequences

- Authors can fix typos and manage contributions without destroying other Students' Q&A threads; Question deletion is impossible once any Answer exists.
- Deleted content is unrecoverable (no soft delete or history) and storage cleanup failures are logged rather than blocking deletion.
- `acceptedAnswerId` and `answerCount` remain consistent under concurrent writes through `FOR UPDATE` transactions.
- `editedAt` accurately reflects content edits without false positives from Drizzle `$onUpdate()` side effects.
