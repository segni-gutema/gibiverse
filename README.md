# Gibiverse

Gibiverse is a web platform where university students share **Course Materials** (past exams, lecture notes, slides, assignments, and lab guides) and help each other through course-scoped **Q&A**. Anyone can browse and search freely; signed-in students can upload files, ask questions, post answers, and manage their own contributions.

```mermaid
flowchart LR
    Visitor["Visitor / Student"] --> Web["Website (Next.js)"]
    Web --> API["API Server (Hono)"]
    API --> DB["Database (PostgreSQL)"]
    API --> Storage["Private File Storage"]
    API --> Email["Email Service"]
    Visitor -. "Direct upload & preview" .-> Storage
```

## Start Here by Role

| I am a…                                                    | Read first                                     | Then explore                                                                                                    |
| ---------------------------------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Non-technical reader** (stakeholder, designer, reviewer) | [How Gibiverse Works](docs/how-it-works.md)    | [Domain Glossary](GLOSSARY.md)                                                                                  |
| **Human developer** (setting up or contributing)           | [Local Development Guide](docs/development.md) | [Architecture](docs/architecture.md), [ADR Index](docs/adr/README.md), [Code Standards](docs/code-standards.md) |
| **Coding agent** (implementing or reviewing changes)       | [AGENTS.md](AGENTS.md)                         | Task-specific docs routed from `AGENTS.md`                                                                      |

## Workspaces

- `apps/web` (`@gibiverse/web`) — Next.js App Router frontend, `/api/*` rewrite proxy, and UI pages.
- `apps/api` (`@gibiverse/api`) — Hono HTTP API, Better Auth server, domain modules, Drizzle ORM schema, storage, and email providers.
- `apps/e2e` (`@gibiverse/e2e`) — Playwright end-to-end browser tests.
- `packages/shared` (`@gibiverse/shared`) — Live-TypeScript domain types, Zod validators, constants, and shared utilities.
- `packages/api-client` (`@gibiverse/api-client`) — Typed Hono `hc` RPC client consumed by `@gibiverse/web`.
- `packages/ui` (`@gibiverse/ui`) — Shared shadcn (`base-nova` / `@base-ui/react`) UI primitives and theme tokens.
- `packages/eslint-config` (`@gibiverse/eslint-config`) — Shared ESLint configuration.
- `packages/typescript-config` (`@gibiverse/typescript-config`) — Shared `tsconfig` bases.
- `packages/vitest-config` (`@gibiverse/vitest-config`) — Shared Vitest base and React/jsdom configurations.

## Quickstart

Prerequisites: **Node.js `>=22.12.0`**, **pnpm `11.25.0`**, and **Docker** (with Docker Compose).

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
docker compose up -d postgres-dev --wait
pnpm --filter @gibiverse/api db:push
pnpm --filter @gibiverse/api db:seed
pnpm dev
```

This starts the web app at `http://localhost:3000` and the API at `http://localhost:8787`. For Mailpit, env variables, storage parity, testing tiers, and troubleshooting, see [docs/development.md](docs/development.md).

## Common Checks

```bash
pnpm lint
pnpm typecheck
pnpm format:check
pnpm check-glossary
pnpm check-docs
pnpm test
```

## Documentation Index

- [How Gibiverse Works (plain-English guide)](docs/how-it-works.md)
- [Local Development Guide](docs/development.md)
- [Domain Glossary](GLOSSARY.md)
- [Project Overview & Scope](docs/project-overview.md)
- [Architecture](docs/architecture.md)
- [UI Context & Tokens](docs/ui-context.md)
- [Code Standards](docs/code-standards.md)
- [AI Workflow Rules](docs/ai-workflow-rules.md)
- [ADR Index](docs/adr/README.md)
