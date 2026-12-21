# Remove Q&A Vote feature for v2 launch

Date: 2026-12-21
Status: Accepted (supersedes ADR 0004 until voting returns)

## Context

v1 shipped a polymorphic **Vote** feature on **Question**s and **Answer**s, with database-level serialization and score maintenance locked in [ADR 0004](0004-concurrent-vote-serialization.md). v2 ("Public Launch & Community Essentials") stays free of social and engagement features at launch, and **Vote** adds Neon Free query and lock footprint (projections, joins, transactional score writes) without being essential to studying. Removing it in v2 was locked in [Decide removal contract for existing v1 Q&A Vote feature](https://github.com/segni-gutema/gibiverse/issues/145).

## Decision

- **Hard-drop Vote persistence in one forward Drizzle migration:** drop the `vote` table and the `question.vote_score` and `answer.vote_score` columns. No archive table and no deprecated columns; already-committed migrations stay untouched. Operators with non-ephemeral v1 data take a `pg_dump` backup before migrating.
- **Remove vote APIs and contracts:** unmount `POST /api/votes` (standard Hono `404`, no `410` tombstone); delete `apps/api/src/routes/votes.ts`, `apps/api/src/modules/voting/`, and `apps/api/src/lib/queries.ts`; remove `voteScore`, `studentVote`, `userVote`, `most_voted`, and related shared types/schemas/utilities from `@gibiverse/shared`, API responses, and the web UI.
- **Stop auth-aware public reads:** remove `optionalAuth` from `GET /api/questions`, `GET /api/questions/:id`, and `GET /api/search` (no session lookups on public reads against Neon Free). Keep the `optionalAuth` helper itself (and the dev-only `/api/test-public` test) for future auth-aware reads.
- **Rank the home overview by recency:** `GET /api/overview` orders recent questions by `createdAt DESC, id DESC` (matching "Recent Course Materials"), and `/` labels the section "Recent Questions" without vote badges or copy.
- **Governance:** keep `Vote` in `GLOSSARY.md` annotated `_(deferred out of v2)_`, leave `scripts/check-glossary.ts` untouched, and leave ADR 0004 unmodified as a historical record. This ADR supersedes ADR 0004 until voting is reintroduced.

## Consequences

- v2 launches with zero social/engagement features and a simpler, lighter Q&A read path.
- Existing vote rows and score columns are permanently dropped by design.
- Re-introducing voting later needs a fresh migration, API contract, UI, and a superseding ADR.
