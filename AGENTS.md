## Agent skills

### Application Building Context

Read the following files in order before implementing
or making any architectural decision:

1. `docs/project-overview.md` — product definition,
   goals, features, and scope
2. `docs/architecture.md` — system structure,
   boundaries, storage model, and invariants
3. `docs/ui-context.md` — theme, colors, typography,
   and component conventions
4. `docs/code-standards.md` — implementation rules
   and conventions
5. `docs/ai-workflow-rules.md` — development workflow,
   scoping rules, and delivery approach

If implementation changes the architecture, scope, or
standards documented in the context files, update the
relevant file before continuing.


### Issue tracker

GitHub Issues on `segni-gutema/gibiverse` (via `gh`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default roles: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `GLOSSARY.md` + `docs/adr/`. See `docs/agents/domain.md` and `docs/architecture.md` for the request lifecycle and vertical-slice guide.

### Coding standards

Base UI (`render` prop, not Radix `asChild`), `node --import tsx --test`, `gh`/git sandbox boundaries, and async waiting rules: see `docs/code-standards.md`.

### UI visual verification

Verify rendered UI and prototype views in a headless browser via `browser_eval` (`next-devtools` MCP) before requesting human review. See `.agents/skills/prototype/UI.md` for UI prototypes.

<!-- BEGIN:turborepo-agent-rules -->

## This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
