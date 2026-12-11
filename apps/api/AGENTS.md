<!-- BEGIN:hono-agent-rules -->
## hono
### Hono CLI

Run `npx hono --help` first, and use the CLI instead of a dev server.

### Hono Documentation for Agents
When looking up Hono documentation or API reference:
- Start with `https://hono.dev/llms.txt` for an index of all documentation pages with descriptions.
- Use `https://hono.dev/llms-full.txt` for the complete documentation set in a single file.
- Fetch any specific doc page as raw Markdown using the `Accept: text/markdown` header:
  ```bash
  curl -H 'Accept: text/markdown' https://hono.dev/docs/<path>
  ```
<!-- END:hono-agent-rules -->

<!-- BEGIN:database-and-migration-agent-rules -->

## Database & Migrations
Always use the `drizzle` skill when modifying database schemas, writing queries, or generating migrations.

Rules for database changes:
### 1. Rapid Local Prototyping Phase -> Use `push`
- Use `pnpm drizzle-kit push` when iteratively creating new feature branches, adding test tables, or prototyping local schema changes.
- Do NOT generate migration files for temporary local adjustments or minor type tweaks.

### 2. Feature Completion / Team Shared Phase -> Use `generate` + `migrate`
- Once a schema change is finalized or ready to commit to git, use the `drizzle` skill to run `pnpm drizzle-kit generate` to generate version-controlled SQL migration files.
- Always inspect and display the generated SQL migration file to the user before running or committing it.

### 3. Data Safety & Renames
- When renaming columns or changing column types, use the interactive decision guide in the `drizzle` skill to prevent dropping existing columns and losing local data.
- NEVER run `push` against staging or production environments.
<!-- END:database-and-migration-agent-rules -->

## Hono CLI (Project Notes)

Run Hono CLI commands from `apps/api` using `src/app.ts` (which exports the Hono app without starting the Node server) and mark `pg` and `dotenv` as external:

```bash
pnpm --filter @gibiverse/api exec hono --help
cd apps/api
pnpm exec hono routes -e pg -e dotenv src/app.ts
pnpm exec hono request -e pg -e dotenv / src/app.ts
```