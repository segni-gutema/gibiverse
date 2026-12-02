# Single-origin auth and API proxy via Next.js rewrites

Date: 2026-11-09
Status: Accepted

## Context

`apps/web` (Next.js) and `apps/api` (Hono + Better Auth) run as separate processes on different ports (`3000` and `8787`). Exposing the API on a separate origin in the browser introduces CORS configuration, third-party cookie restrictions, and cross-origin redirect complications during Google OAuth callbacks.

## Decision

- Better Auth runs in Hono (`apps/api`) at `/api/auth/*` with direct database access.
- Next.js (`apps/web`) rewrites `/api/:path*` to the Hono API server (`API_URL`), giving the browser a single origin (`localhost:3000`).
- Server Components forward incoming `cookie` headers when calling `@gibiverse/api-client` and use dynamic SSR rendering so **Student** sessions are validated per request.
- Hono protects write endpoints using `requireAuth` middleware.

## Consequences

- Standard HTTP-only `SameSite=Lax` session cookies work seamlessly without CORS or third-party cookie workarounds.
- Server Components render with accurate **Student** session state and **Vote** projections.
- Both `apps/web` and `apps/api` must be running (or `API_URL` reachable) for `/api/*` requests to resolve.
