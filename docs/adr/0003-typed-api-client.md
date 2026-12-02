# Typed RPC client via @gibiverse/api-client and Hono hc

Date: 2026-11-18
Status: Accepted

## Context

Ad-hoc `fetch` wrappers scattered across `apps/web/lib` lacked compile-time guarantees for route URLs, path parameters, request bodies, and response shapes, allowing backend changes to break frontend callers silently at runtime.

## Decision

- Unify API calls under `@gibiverse/api-client` (`packages/api-client`), built on Hono's `hc` RPC client bound directly to `apps/api` route type definitions.

## Consequences

- End-to-end type safety for route URLs, path parameters, request JSON bodies, and responses in Next.js pages and components.
- Type mismatches and route changes are caught at compile time during `pnpm typecheck`.
- Eliminates manual endpoint typings and intermediate OpenAPI code-generation build steps.
