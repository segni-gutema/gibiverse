# User role split and anonymize-on-delete account removal

Date: 2026-12-21
Status: Accepted

## Context

v1 modeled every authenticated actor as a single `Student` concept that mixed authentication identity, contributor permissions, and an implied public identity. v2 introduces a private dashboard and account settings, and prepares for future roles (`Moderator`, `Admin`) without conflating them with private account settings or a public showcase. Deleting an account must not destroy shared study contributions or break other students' Q&A threads. Locked in [Decide Student dashboard, personal contributions, and account management scope](https://github.com/segni-gutema/gibiverse/issues/137).

## Decision

- **Split the people vocabulary (`GLOSSARY.md`):**
  - **User**: an authenticated person on Gibiverse with an assigned role; `user.role` defaults to `"student"` in v2.
  - **Account**: a User's authentication identity, sign-in credentials, and private account settings.
  - **Student**: the contributor role granting permission to upload **Course Material**s, ask **Question**s, post **Answer**s, and accept **Answer**s.
  - **Profile**: a public-facing identity and showcase, explicitly deferred out of v2 (distinct from private account settings).
- **Private dashboard and account routes:** `/dashboard` lists the signed-in User's personal contributions (Course Materials, Questions, Answers; newest-first, 20 per page, with Accepted Answer status and Edit/Delete action slots). `/dashboard/account` provides Identity (editable `name`, immutable `email`, no affiliation fields or avatar upload), password management (`changePassword` for credential Users; authenticated server-side `auth.api.setPassword` via `POST /api/account/set-password` for passwordless Google-only Users), Google OAuth linking (`linkSocial` with `allowDifferentEmails: false`; `unlinkAccount` only when a credential password exists), and account deletion. All `/dashboard` routes and backing APIs require authentication; retain `studentId` / `studentName` JSON keys on read DTOs for contract stability.
- **Anonymize and preserve contributions on deletion:** Better Auth `deleteUser` removes only the `user` row plus its `session`, `account`, and `verification` rows. `course_material.user_id`, `question.user_id`, and `answer.user_id` become nullable with `ON DELETE SET NULL`; author joins switch from `INNER JOIN user` to `LEFT JOIN user`, returning `studentId: null` and `"Deleted User"` when `user_id` is `NULL`. Accepted Answer selections and all contributions remain intact.
- **Conditional deletion confirmation:** credential Users confirm with their current password plus a destructive confirmation dialog; passwordless Google OAuth-only Users confirm through Better Auth's `sendDeleteAccountVerification` email link.
- **Glossary tooling follow-up:** `scripts/check-glossary.ts` stays untouched in the consolidation pass; the implementation slice removes `account(s)` and `profile(s)` from `domainRules` while keeping `member(s)` avoided.

## Consequences

- Contributions survive account deletion, and other Students' threads remain readable with an anonymized `"Deleted User"` author.
- Every author read query must use `LEFT JOIN user` and tolerate `studentId: null`.
- Future roles extend `user.role`; there are still no `Moderator`/`Admin` permissions or public `Profile` pages in v2.
- The protected glossary checker temporarily still flags the newly canonical words `account`/`profile` in implementation code until its scheduled follow-up update.
