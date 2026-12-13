# Vitest, MSW, Playwright, and Docker Compose testing

Date: 2026-12-12
Status: Accepted

## Context

Gibiverse initially standardized on Node's built-in test runner (`node --import tsx --test`) and host-binary PostgreSQL helper scripts (`apps/api/scripts/test-db.sh` and `test-local.sh`). While lightweight at project inception, this setup introduced several limitations as the application grew:

1. **No built-in React/DOM component ergonomics** — testing Next.js client components required custom `jsdom` bootstrap shims (`apps/web/test/dom.ts`) without `@testing-library/react`, `@testing-library/user-event`, or `jest-dom` matchers.
2. **No standardized frontend network mocking** — `apps/web` lacked a shared mechanism to intercept `@gibiverse/api-client` HTTP calls and simulate network failures or error responses deterministically.
3. **No end-to-end browser coverage** — there was no automated browser runner to verify multi-page flows (sign-up/sign-in, Course Material upload, Q&A, Voting, and route guards) against a live stack.
4. **Host-coupled test database scripts** — relying on host-installed PostgreSQL binaries caused environment drift across developer machines and CI.
5. **No unified coverage or order-independence checks** — `node:test` lacked a shared workspace configuration for V8 coverage (`@vitest/coverage-v8`) and randomized test execution (`sequence.shuffle`).

## Decision

Replace `node:test` and host-binary database scripts with a unified testing stack:

- **Vitest (`@gibiverse/vitest-config`)** as the standard runner for unit tests (`test:unit`), integration tests (`test:integration`), and V8 coverage (`test:coverage`). Shared base and React/jsdom configurations enforce `sequence: { shuffle: true }`, `@vitest/coverage-v8`, and per-test fixture cleanup (`onTestFinished`).
- **Testing Library + `jsdom`** (`@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`) for React component tests in `apps/web`.
- **MSW (`msw`)** for deterministic frontend API mocking and network-failure simulation in `apps/web/test/integration/`.
- **Playwright (`@playwright/test`)** for end-to-end browser tests (`test:e2e`).
- **Docker Compose (`postgres-dev` / `postgres-test`)** for reproducible local and integration-test PostgreSQL instances, replacing host-binary database scripts.
- **Jest remains disallowed** to avoid maintaining two competing test ecosystems.

## Consequences

- **Consistent workspace configuration:** Every package and app extends `@gibiverse/vitest-config`, enabling `test:unit`, `test:integration`, `test:e2e`, and `test:coverage` orchestration in Turborepo.
- **Better test isolation:** `sequence.shuffle` and `onTestFinished` surface hidden state coupling early.
- **Accurate frontend integration testing:** MSW and Testing Library test real component rendering, user interactions, and HTTP error paths without hitting a live database.
- **Reproducible API integration & E2E environments:** Docker Compose (`postgres-test`) eliminates host PostgreSQL version drift, while `apps/api` integration tests remain uncached in Turborepo (`cache: false`).
- **Legacy runner retired:** All workspace unit and integration suites run exclusively on Vitest (`node:test` and host-binary database scripts have been removed).
