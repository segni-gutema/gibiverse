## Agent skills

Start with only the docs needed for your task. Don't load every doc upfront.

### Task-to-Doc Router

| Task area                                                        | Read these first                                                      |
| ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| **Any task** (scoping, when to split/stop, verification)         | [docs/ai-workflow-rules.md](docs/ai-workflow-rules.md)                |
| **Product scope, user flows, or out-of-scope check**             | [docs/project-overview.md](docs/project-overview.md)                  |
| **Non-technical / high-level overview**                          | [docs/how-it-works.md](docs/how-it-works.md)                          |
| **System boundaries, DB/storage, auth, API surface, invariants** | [docs/architecture.md](docs/architecture.md)                          |
| **Why a past decision was made**                                 | [docs/adr/README.md](docs/adr/README.md) (then only the relevant ADR) |
| **Local env, Docker, Mailpit, testing commands**                 | [docs/development.md](docs/development.md)                            |
| **Coding conventions (TS, API, frontend, testing)**              | [docs/code-standards.md](docs/code-standards.md)                      |
| **UI tokens, layout patterns, components**                       | [docs/ui-context.md](docs/ui-context.md)                              |
| **Canonical domain terms**                                       | [GLOSSARY.md](GLOSSARY.md)                                            |

If your change alters architecture, scope, vocabulary, or standards, update the single canonical doc in the same task and run `pnpm check-docs` + `pnpm check-glossary`.

### Issue tracker

GitHub Issues on `segni-gutema/gibiverse` (via `gh`). See [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md).

### Triage labels

Default roles: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See [docs/agents/triage-labels.md](docs/agents/triage-labels.md).

### Domain docs

Single-context: root [GLOSSARY.md](GLOSSARY.md) + [docs/adr/README.md](docs/adr/README.md). See [docs/agents/domain.md](docs/agents/domain.md).

### Non-negotiable reminders

- Base UI `render` prop + `nativeButton={false}` on non-buttons — never Radix `asChild`.
- Vitest + MSW + Playwright — never Jest.
- All contracts live in `@gibiverse/shared`; never duplicate Zod schemas.
- Verify UI changes visually in a headless browser via `browser_eval` (`next-devtools` MCP) before requesting human review (see `.agents/skills/prototype/UI.md` for prototypes).

<!-- BEGIN:turborepo-agent-rules -->

## This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
