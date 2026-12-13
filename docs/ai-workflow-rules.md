# AI Workflow Rules

Follow these rules on every task in this repository. They are commands, not suggestions.

## 1. Overall Approach

1. Build **spec-driven and incrementally** along vertical slices (`packages/shared` -> `apps/api/src/db` -> `apps/api/src/modules` & `routes` -> `apps/web`).
2. Read [project-overview.md](file:///home/segni/gibiverse/docs/project-overview.md), [architecture.md](file:///home/segni/gibiverse/docs/architecture.md), [GLOSSARY.md](file:///home/segni/gibiverse/GLOSSARY.md), and [code-standards.md](file:///home/segni/gibiverse/docs/code-standards.md) before writing code.
3. Ground every change in the existing codebase. Inspect the target files before proposing or applying edits.

## 2. Scoping Rules

1. **Work on one feature unit at a time.** Never combine unrelated features, refactors, or cleanup into the same task.
2. **Do not make speculative changes.** Implement only what the current task or spec explicitly requires. Do not add "helpful" extra endpoints, form fields, config flags, abstractions, or future-proofing hooks.
3. **Respect the Out of Scope list.** Never implement or scaffold anything listed under **Out of Scope** in [project-overview.md](file:///home/segni/gibiverse/docs/project-overview.md) unless the user explicitly approves a scope change first.
4. **Do not install new dependencies without approval.** Use existing workspace packages (`@gibiverse/shared`, `@gibiverse/api-client`, `@gibiverse/ui`, `@gibiverse/vitest-config`) and approved stack libraries. Never install Radix UI or Jest.
5. **Keep refactors local.** Do not reorganize unrelated folders, rename existing symbols across unrelated modules, or rewrite working code outside the active unit.

## 3. When to Split Work into Smaller Steps

Split the task and confirm the plan with the user before coding whenever any of the following apply:

1. The request touches more than one domain unit (for example, `Course Materials` and `Q&A` in the same request).
2. A single unit requires both a database schema migration (`drizzle-kit generate`) and multi-page UI changes.
3. A unit touches more than 6–8 files across `packages/shared`, `apps/api`, and `apps/web`.
4. The request mixes a bug fix with a new feature or architectural change.

When splitting, complete and verify **Step 1** end-to-end (including tests) before starting **Step 2**.

## 4. Handling Missing or Ambiguous Requirements

When a requirement is undefined, ambiguous, or contradicts existing docs or code, follow this exact sequence:

1. **Check canonical docs first:** Look in [project-overview.md](file:///home/segni/gibiverse/docs/project-overview.md), [architecture.md](file:///home/segni/gibiverse/docs/architecture.md), [GLOSSARY.md](file:///home/segni/gibiverse/GLOSSARY.md), and `docs/adr/*.md` to see if the decision is already recorded.
2. **Check existing implementation:** Inspect the closest existing route, module, schema, and page to see the established pattern.
3. **If still undefined or contradictory, STOP.** Do not guess, invent defaults, or pick a silent fallback for product behavior, validation rules, error codes, or UI layout.
4. **Ask the user directly:** State the exact gap you found, cite the conflicting files if any, and present 2–3 concrete options with a clear recommendation. Wait for the user's answer before writing code.

## 5. Protected Files (Do Not Modify Without Explicit Instruction)

Never edit, delete, or overwrite the following without explicit user instruction for that specific file:

- `packages/ui/src/components/*` and `packages/ui/src/styles/globals.css` (generated/shared shadcn + Base UI primitives and theme tokens)
- Already-committed SQL migrations in `apps/api/src/db/` (create a new migration instead of editing history)
- Managed agent blocks in `AGENTS.md` (`nextjs-agent-rules`, `turborepo-agent-rules`, `hono-agent-rules`, `database-and-migration-agent-rules`)
- Accepted historical ADRs in `docs/adr/0001-*.md` through `docs/adr/0007-*.md` (supersede with a new ADR instead of rewriting history)
- `packages/eslint-config/*`, `packages/typescript-config/*`, and `tsconfig.json` compiler strictness settings
- `apps/web/components.json` and `scripts/check-glossary.ts`

## 6. Keeping Documentation in Sync with Implementation

Update documentation **in the same unit** whenever code changes cross these boundaries — never leave docs stale:

1. **Product scope, user flows, or feature boundaries change:** Update [project-overview.md](file:///home/segni/gibiverse/docs/project-overview.md).
2. **Stack, folder ownership, storage, auth, or invariants change:** Update [architecture.md](file:///home/segni/gibiverse/docs/architecture.md).
3. **New domain noun or renamed concept is introduced:** Update [GLOSSARY.md](file:///home/segni/gibiverse/GLOSSARY.md) and run `pnpm check-glossary`.
4. **Significant architectural or product trade-off is made:** Add a new numbered record in `docs/adr/NNNN-<short-title>.md` using `Context`, `Decision`, and `Consequences`.
5. **Schema change is finalized for commit:** Inspect and display the generated SQL migration from `pnpm --filter @gibiverse/api db:generate` before running or committing it.

## 7. Verification Checklist Before Moving to the Next Unit

Do not mark a unit done or start the next unit until **every** applicable check below passes after your final edit:

- [ ] **Contracts & Glossary:** All new schemas/types live in `@gibiverse/shared` and `pnpm check-glossary` passes with zero violations.
- [ ] **Lint, Types & Formatting:** `pnpm turbo lint typecheck format:check` passes with zero errors.
- [ ] **Tests:** Relevant Vitest and Playwright suites pass (`pnpm test`, `pnpm test:unit`, `pnpm test:integration`, `pnpm test:e2e`, `pnpm test:coverage`, or package-scoped `pnpm --filter <pkg> test`) with zero skipped or relaxed assertions.
- [ ] **UI Visual Check (if UI changed):** Rendered views verified in a headless browser via `browser_eval` (`next-devtools` MCP) with zero console/layout errors.
- [ ] **Docs Synced:** Any affected doc (`project-overview.md`, `architecture.md`, `GLOSSARY.md`, or a new ADR) is updated.
- [ ] **Scope Audit:** `git diff` contains only files required for the active unit and zero changes to protected files.
