# Free-Tier Hosting and Managed PostgreSQL 16 Options for Gibiverse

Research findings for **Gibiverse** (`apps/web` Next.js 16 App Router with `dynamic = "force-dynamic"` SSR + `/api/*` rewrite, `apps/api` Hono v5 on `@hono/node-server` with `pg.Pool`, and Better Auth session cookies) evaluated against primary/official provider documentation and the current codebase.

---

## 1. Executive Summary & Viability Verdict

| Topology / Component | Verdict | Key Rationale |
| --- | --- | --- |
| **Split PaaS (No Card): Vercel Hobby (`apps/web`) + Koyeb Free (`apps/api`) + Neon Free (`pg`)** | **Viable for non-commercial prototyping (with upload caveat)** | Zero credit card required for Vercel/Neon (Koyeb may request verification on abuse checks). Single-origin `/api/*` rewrite preserves `SameSite=Lax` cookies. **Caveat:** `apps/api` currently uses `LocalStorage` (`./uploads`), which is lost on Koyeb sleep/redeploy, and buffers full uploads in 512 MB RAM; external rewrite bypasses Vercel's 4.5 MB Function limit, but 120 s CDN proxy timeout and 512 MB backend RAM make direct-to-S3/R2 presigned uploads strongly recommended for 50 MB `Course Material` files. |
| **Always-On Single VM (Card Required): Oracle Cloud Always Free (`VM.Standard.A1.Flex`) + Neon Free (`pg`)** | **Best runtime stability & zero sleep** | Up to 2 OCPUs / 12 GB RAM (1,500 OCPU hrs & 9,000 GB hrs/mo) and 200 GB block storage run `apps/web`, `apps/api`, and Caddy/Nginx together with zero cold starts, persistent disk for `./uploads`, and full control over body/timeout limits. Requires credit/debit card verification and has a 7-day idle reclamation policy (<20% CPU). |
| **Fly.io Free Plan + Fly Managed Postgres** | **Conditional (card + hard billing cliff)** | Requires a credit card to unlock the $5/mo recurring allowance (without a card, limited to a 7-day / $1 trial with 5-min runtime auto-stop). Exceeding $5 cancels the waiver and bills the full month from $0.01. Fly Proxy retry buffering (~10 MB) can fail >10 MB uploads with `502` when waking a stopped Machine. |
| **Render Free Web Service** | **Poor fit for `apps/web` + `apps/api` pair** | Spins down after 15 min idle with ~1 min cold-start latency, which exceeds Next.js `next start` default 30 s `proxyTimeout` and degrades SSR UX. Ephemeral disk wipes `./uploads`. |
| **Railway Trial / Free** | **Viable short-term / low-traffic** | 30-day $5 trial, then perpetual Free plan ($5/mo credit, no card, max 1 vCPU / 0.5 GB RAM / 0.5 GB volume per service). Sleeps after 5–10 min outbound inactivity. |
| **Cloudflare Workers / Pages Free** | **Not viable without major refactor** | 10 ms CPU time limit and 3 MiB script size limit on Free tier cannot run full Next.js 16 `force-dynamic` SSR (`@opennextjs/cloudflare`), nor `@hono/node-server` + `pg.Pool` + `LocalStorage`. |
| **Managed Postgres 16: Neon Free** | **Recommended** | Perpetual free (no card), 1 GB/project, 100 CU-hours/mo, scales to zero after 5 min idle (~200–500 ms wake), PgBouncer (`-pooler`) up to 10,000 connections, and uses Let's Encrypt certs compatible with `pg.Pool` (`?sslmode=verify-full`) with zero code changes. |
| **Managed Postgres 16: Render / Koyeb / Supabase / Aiven** | **Not recommended / Caveated** | **Render Free** expires after 30 days. **Koyeb Free** allows only 5 active compute hours/month. **Supabase Free** caps at 500 MB, pauses after 7 days idle (manual resume), is IPv6-only on direct connections, and requires `prod-ca-2021.crt` for `verify-full`. **Aiven Free** caps at 20 connections with no pooling and requires `ca.pem` for `verify-full`. |

---

## 2. Codebase Grounding (Current Production Constraints)

Inspection of the Gibiverse repository establishes the exact runtime behaviors that constrain hosting choices:

- **Next.js 16 App Router + `/api/*` rewrite (`apps/web/next.config.ts`, `pnpm-workspace.yaml`):** Runs `next@16.4.6` with `dynamic = "force-dynamic"` on SSR pages and rewrites `/api/:path*` to `${API_URL}/api/:path*`.
- **Session gating in `apps/web/proxy.ts`:** Uses Next.js 16's `proxy` convention to inspect `better-auth.session_token` or `__Secure-better-auth.session_token` cookies on page routes. Crucially, `config.matcher` excludes `/api` (`"/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)"`), so `/api/*` requests are not buffered by `proxy.ts`.
- **SSR vs. Browser API Calls (`apps/web/lib/server-api-client.ts`, `packages/api-client/src/index.ts`):**
  - Browser components call `createClient()`, resolving `location.origin` so requests stay same-origin (`/api/*`) via the Next.js rewrite.
  - Server Components call `getServerClient()`, which forwards the incoming `cookie` header directly to `API_URL` (`process.env.API_URL || "http://localhost:8787"`) server-to-server.
- **50 MB `Course Material` Uploads & Streaming (`packages/shared/src/types/course-material.ts`, `apps/web/lib/upload-course-material.ts`, `apps/api/src/routes/course-materials.ts`, `apps/api/src/storage/index.ts`):**
  - `MAX_FILE_SIZE_MB = 50` (`50 * 1024 * 1024` bytes).
  - Uploads use `XMLHttpRequest` (`POST /api/course-materials`) through the Next.js `/api/*` rewrite.
  - Hono calls `c.req.valid("form")` and `Buffer.from(await file.arrayBuffer())`, buffering the full file in API process memory before writing via `LocalStorage` (`./uploads`). `STORAGE_PROVIDER=s3` currently throws an unimplemented error.
  - Downloads and previews (`/api/course-materials/:id/download` and `/preview`) stream via `c.body(result.data.stream)` through `/api/*`.
- **Database Driver & Networking (`apps/api/src/db/index.ts`, `apps/api/src/index.ts`):**
  - `apps/api` runs Hono v5 on `@hono/node-server` (`^2.1.11`) with `dns.setDefaultResultOrder("ipv4first")`.
  - Connects using `new pg.Pool({ connectionString })` (`pg@^8.23.1`, `pg-connection-string@2.14.1`) with no explicit `ssl` object or `pool.on("error", ...)` listener.
- **Better Auth (`apps/api/src/lib/auth.ts`, `apps/api/src/lib/env.ts`, `apps/api/src/middleware/auth.ts`):**
  - Mounted at `/api/auth/*` with `baseURL: env.betterAuth.url` and `trustedOrigins: env.betterAuth.trustedOrigins`. Does not currently enable `advanced.trustedProxyHeaders`.
  - Production requires non-fallback `DATABASE_URL` (or `PGHOST`), `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET`.

---

## 3. Hosting Platforms Comparison (`apps/web` & `apps/api`)

| Platform | Tier Type & Card Requirement | Compute / Storage / Egress Limits | Sleep / Cold Start Behavior | Request Body Size & Timeouts | Suitability for `apps/web` / `apps/api` |
| --- | --- | --- | --- | --- | --- |
| **Vercel Hobby** | **Perpetual free** (non-commercial personal/hobby use only); no card required | Serverless/Edge Functions; 2,048 routes per deployment ([Vercel Limits](https://vercel.com/docs/accounts/plans/limits)) | Serverless cold starts (ms–low seconds) on idle functions; no full-app sleep screen | **Functions:** 4.5 MB request/response body cap (20 MiB beta requires Pro/Enterprise 4 GB memory + Fluid Compute); 300 s max function duration on Hobby.<br>**External Rewrites (CDN):** Bypass Functions; **120 s** proxied request timeout for first byte / between stream chunks ([Vercel Limits](https://vercel.com/docs/limits)) | **Good for `apps/web`** (non-commercial) when `/api/*` rewrites to an external `apps/api`, provided auth/API routes avoid CDN caching and uploads eventually move to presigned S3/R2 URLs. |
| **Render Free** | **Perpetual free** (Web Services); no card required | 750 free instance hours/workspace/month; **512 MB RAM**, ~0.1 CPU; **ephemeral filesystem** ([Render Free](https://render.com/docs/free)) | Spins down after **15 min** without inbound traffic; **~1 min** spin-up delay with interstitial loading page ([Render Free](https://render.com/docs/free)) | 100-min platform HTTP response limit; supports chunked response streaming; no low hardcoded payload cap, but 512 MB RAM OOMs on large buffered uploads | **Weak for production UX:** 1-min wake-up breaks Next.js `next start` default 30 s `proxyTimeout` and causes slow SSR; ephemeral disk wipes `./uploads`. |
| **Koyeb Free** | **Perpetual free** (1 Web Service/org); card not normally required but may be requested for verification | **512 MB RAM**, **0.1 vCPU**, 2 GB SSD; Frankfurt (`fra`) or Washington (`was`) only; no persistent volumes ([Koyeb Instances](https://www.koyeb.com/docs/run/instances)) | Scales to zero after **1 hour** idle (cannot be disabled on Free); **1–5 s** deep-sleep wake (or ~200 ms light sleep) ([Koyeb Instances](https://www.koyeb.com/docs/run/instances)) | **100 s** default HTTP connection timeout at Global Edge Network; no low hardcoded body cap (framework/RAM bound) | **Viable for `apps/api`** (far better wake-up than Render), though 512 MB RAM is tight for buffering 50 MB uploads and ephemeral SSD loses `./uploads`. |
| **Fly.io Free** | **7-day / $1 trial** without card (5-min max Machine runtime); **Free plan ($5/mo credit)** with card, rolls to full PAYG from $0.01 if exceeded ([Fly.io Pricing](https://fly.io/docs/about/pricing/)) | Up to 3 shared Machines, 5 GB volumes, 1 Managed Postgres (Developer); shared-cpu-1x 256 MB starts ~$2.19/mo if always-on; volumes $0.15/GB/mo; egress $0.02/GB NA/EU ([Fly.io Pricing](https://fly.io/docs/about/pricing/)) | Auto-stop/auto-start via Fly Proxy; stopped Machines pay only for volume storage; wake is typically sub-second–few seconds | No hard duration cap once running; **Fly Proxy ~10 MB request buffering cap** for retries/cold-start wake (>10 MB fails with `502` if waking a stopped Machine) | **Viable with card** if budget stays under $5/mo (use volumes for `./uploads` or keep always-on to avoid >10 MB cold-start proxy `502`). Watch hard billing cliff. |
| **Railway Trial / Free** | **30-day $5 trial**, then **perpetual Free** ($5/mo credit, no card) ([Railway Pricing](https://docs.railway.app/pricing)) | Free: 1 project, up to 3 services, max **1 vCPU / 0.5 GB RAM** per service, **1 volume (0.5 GB)**, 1 bucket (10 GB) ([Railway Pricing](https://docs.railway.app/pricing)) | Free plan runs serverless: sleeps after **5–10 min** without outbound traffic; wakes automatically on request ([Railway Pricing](https://docs.railway.app/pricing)) | No hard platform byte cap on HTTP request body; upload must finish within **5 min**; HTTP requests run up to **15 min** with continuous transfer (5 min idle) | **Viable for low-traffic testing**; 0.5 GB RAM and 0.5 GB volume cap restrict `LocalStorage` uploads and concurrent 50 MB buffering. |
| **Cloudflare Workers / Pages Free** | **Perpetual free**; no card required | **100,000 req/day**, **10 ms CPU time/request**, 128 MB RAM, **3 MiB** compressed Worker size (Free) ([CF Workers Limits](https://developers.cloudflare.com/workers/platform/limits/)) | V8 isolates (~0–5 ms cold start), no idle sleep | **100 MB** max request body on Free/Pro zones; Hyperdrive Free limited to **100,000 SQL queries/day** ([CF Hyperdrive](https://developers.cloudflare.com/hyperdrive/)) | **Not viable on Free tier** for `apps/web` (OpenNext Next.js bundle typically >3 MiB and `force-dynamic` SSR exceeds 10 ms CPU) or `apps/api` (Node server + `pg` + `LocalStorage`). |
| **Oracle Cloud Always Free** | **Perpetual free**; **credit/debit card mandatory** for identity verification ([OCI Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)) | Ampere A1 (`VM.Standard.A1.Flex`): **1,500 OCPU hrs & 9,000 GB hrs/mo** (2 OCPUs / 12 GB RAM in current docs; legacy tenancies 4 OCPUs / 24 GB); **200 GB** block storage; **10 TB/mo** egress ([OCI Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)) | **Always-on** (no sleep-on-idle), but OCI may reclaim Always Free compute if CPU stays <20% for 7 consecutive days | Controlled solely by your reverse proxy (Nginx/Caddy) and Node server | **Best free technical fit** if a card is acceptable and self-managed Linux/TLS ops are OK: zero cold starts, 12 GB RAM, persistent disk, single origin. |

---

## 4. Request Size, Streaming & Timeout Analysis (50 MB `Course Material` Uploads)

Gibiverse allows `Course Material` uploads up to **50 MiB** (`MAX_FILE_SIZE_MB = 50` in `packages/shared/src/types/course-material.ts`), sent via `XMLHttpRequest` to `POST /api/course-materials` (`apps/web/lib/upload-course-material.ts`) and downloaded/previewed via `GET /api/course-materials/:id/download` and `/preview`.

1. **Vercel Hobby (`apps/web`):**
   - **Vercel Functions & Routing Middleware** enforce a strict **4.5 MB** request and response body limit (`413: FUNCTION_PAYLOAD_TOO_LARGE`); the 20 MiB beta requires Fluid Compute + Pro/Enterprise 4 GB Performance memory + `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1` ([Vercel Limits](https://vercel.com/docs/accounts/plans/limits)).
   - **Why `/api/*` rewrite still needs caution:** In `apps/web/proxy.ts`, `/api` is excluded from `config.matcher`, so `next.config.ts` external rewrites to `API_URL` route directly through Vercel's CDN rather than executing a Vercel Function. However, Vercel's CDN **Proxied Request Timeout** is **120 seconds** across all plans (waiting for the first byte or between streamed chunks, throwing `ROUTER_EXTERNAL_TARGET_ERROR` / `504` on timeout) ([Vercel Limits](https://vercel.com/docs/limits)), and Vercel's official docs strongly recommend direct client-to-storage presigned uploads rather than proxying large files.
2. **Self-Hosted Next.js 16 (`next start` on Oracle/Fly/Railway/Render/Koyeb):**
   - In `next@16.4.6` (`next/dist/server/lib/router-utils/proxy-request.js`), `next.config.ts` external rewrites stream through `httpxy` (`ProxyServer`) with **no 4.5 MB body cap** (`experimental.proxyClientMaxBodySize` defaults to 10 MB only when `proxy.ts` runs and clones request bodies, which `apps/web/proxy.ts` avoids by excluding `api` in `matcher` — [Next.js proxyClientMaxBodySize](https://nextjs.org/docs/app/api-reference/next-config-js/proxyClientMaxBodySize)).
   - **Hidden 30 s Trap:** `proxyRequest` hardcodes a default **`proxyTimeout` of `30000` ms (30 seconds)** unless `experimental.proxyTimeout` is set in `apps/web/next.config.ts`. On a slow student connection (e.g., 50 MB at 10 Mbps = ~40 s) or a cold-starting backend, `next start` will sever the rewrite with `socket hang up` after 30 s.
3. **Backend Memory & Ephemeral Storage (`apps/api`):**
   - `apps/api/src/routes/course-materials.ts` calls `c.req.valid("form")` and `Buffer.from(await file.arrayBuffer())` before saving via `LocalStorage`. On a **512 MB RAM** free container (Render, Koyeb, Railway), multipart parsing + `arrayBuffer` + `Buffer` easily spikes to 100–150+ MB per upload; 2–3 concurrent 50 MB uploads risk OOM-killing the Hono process.
   - Until `STORAGE_PROVIDER=s3` (presigned client-to-object-storage uploads) is implemented, `LocalStorage` (`./uploads`) **cannot persist files** across restarts/sleep on Render Free, Koyeb Free, or volume-less Railway/Fly instances.

---

## 5. Cold Starts & Cascading Sleep Behavior

When `apps/web`, `apps/api`, and PostgreSQL are hosted on separate sleeping free tiers, cold starts **compound sequentially** on the first request after idle:

- **Render Free (`apps/api`) + Neon Free (`pg`):** ~60 s container spin-up + ~200–500 ms DB wake. If `apps/web` runs `next start` with default 30 s `proxyTimeout`, SSR `getServerClient()` or `/api/*` rewrites will time out before Render wakes up.
- **Koyeb Free (`apps/api`) + Neon Free (`pg`):** 1–5 s (or ~200 ms light sleep) API wake + ~200–500 ms DB wake = ~1.5–5.5 s worst-case cold start, comfortably within Vercel's 120 s proxy timeout and Next.js's 30 s default.
- **Fly.io Auto-Stop + Fly Managed Postgres Developer:** Sub-second–few second Machine wake + **8–15 s** Managed Postgres wake (Fly docs recommend 30 s DB connection timeouts — [Fly MPG Overview](https://fly.io/docs/mpg/overview/)). Also, Fly Proxy will reject >10 MB uploads with `502` if it has to wake a stopped Machine.
- **Railway Free (`apps/api`):** Sleeps after 5–10 min without outbound traffic and wakes on inbound request.
- **Supabase Free (`pg`):** **Hard failure mode** — pauses completely after **7 days** of inactivity and requires a manual click in the Supabase dashboard to resume ([Supabase Billing](https://supabase.com/docs/guides/platform/billing)).

---

## 6. Single-Origin `SameSite=Lax` Better Auth Cookie Compatibility

Gibiverse relies on single-origin `SameSite=Lax` cookies (`better-auth.session_token` over HTTP, `__Secure-better-auth.session_token` over HTTPS) across three paths:

1. **Auth mutations & browser RPC (`POST /api/auth/*`, `createClient()`):** Routed via `apps/web/next.config.ts` `/api/*` rewrite to `apps/api`.
2. **Route guard (`apps/web/proxy.ts`):** Reads `better-auth.session_token` / `__Secure-better-auth.session_token` on the Next.js origin.
3. **SSR data fetching (`apps/web/lib/server-api-client.ts`):** `getServerClient()` reads `cookies()` on Next.js and forwards the `cookie` header directly to `API_URL` (`https://api-origin`) server-to-server.

### Compatibility Checklist Across Hosting Topologies

- **Host-only cookies work across `/api/*` rewrites:** Better Auth issues `session_token` as a host-only `HttpOnly; SameSite=Lax; Path=/` cookie (no `Domain` attribute unless `crossSubDomainCookies` is enabled — [Better Auth Cookies](https://better-auth.com/docs/concepts/cookies)). When Vercel or `next start` rewrites `/api/auth/*` to an external Hono host, `Set-Cookie` passes back to the browser and binds to the `apps/web` origin.
- **`BETTER_AUTH_URL` and `BETTER_AUTH_TRUSTED_ORIGINS` (`apps/api/src/lib/env.ts`, `apps/api/src/lib/auth.ts`):**
  - Because Next.js (`proxy-request.js`) and Vercel external rewrites set `Host` to the upstream `apps/api` domain (`changeOrigin: true`), `BETTER_AUTH_URL` **must** be set to the public HTTPS `apps/web` origin (e.g., `https://gibiverse.vercel.app` or custom domain). Better Auth uses `baseURL` to generate Google OAuth callback URLs (`/api/auth/callback/google`) and to mark cookies `Secure` (`__Secure-better-auth.session_token`).
  - `BETTER_AUTH_TRUSTED_ORIGINS` **must** include the public `apps/web` origin so Better Auth's Origin/CSRF validation accepts `POST /api/auth/*` requests proxied from the browser.
  - Note: `apps/api/src/lib/auth.ts` does not currently set `advanced.trustedProxyHeaders: true` ([Better Auth Options](https://better-auth.com/docs/reference/options)). Enabling it is recommended if Gibiverse ever supports multiple preview origins/custom domains via `X-Forwarded-Host` / `X-Forwarded-Proto`.
- **CDN Caching Trap on Vercel Rewrites:** Because `/api/*` passes through Vercel's CDN, ensure authenticated API and `/api/auth/*` responses include `Cache-Control: private, no-store` (or do not return public `Cache-Control` headers) so Vercel's edge cache never serves one student's `Set-Cookie` or session response to another.
- **No cookie breaking in `getServerClient()`:** Because `getServerClient()` forwards the raw `cookie` header server-to-server to `API_URL` and `auth.api.getSession({ headers: c.req.raw.headers })` verifies the signed token in Postgres, `SameSite=Lax` browser restrictions do not affect SSR calls even when `apps/web` and `apps/api` are on different hosts.

---

## 7. Managed PostgreSQL 16 Free Tiers & `pg.Pool` Compatibility

`apps/api/src/db/index.ts` initializes `new pg.Pool({ connectionString })` (`pg@^8.23.1`, `pg-connection-string@2.14.1`) with no custom `ssl` object, and `apps/api/src/index.ts` forces `dns.setDefaultResultOrder("ipv4first")`.

| Provider | PostgreSQL 16 Support & Tier Type | Storage Limit | Compute Hours / Sleep Behavior | Max Connections & Pooling | TLS Requirements & `pg.Pool` (`apps/api/src/db/index.ts`) Compatibility |
| --- | --- | --- | --- | --- | --- |
| **Neon Free** ([Neon Plans](https://neon.com/docs/introduction/plans), [Neon Pooling](https://neon.tech/docs/connect/connection-pooling)) | Yes (PG 16 supported); **perpetual free**, no card | **1 GB** per project (20 GB account total) | **100 CU-hours/mo** per project (up to 2 CU / ~8 GB RAM); **scale-to-zero after 5 min idle** (~200–500 ms wake) | Direct: ~112 connections. Built-in PgBouncer (`-pooler`): **10,000 client connections** | Uses Let's Encrypt (`ISRG Root X1`), trusted by Node's built-in CA store. **Works with zero code changes** using `?sslmode=verify-full` (avoids `pg-connection-string` v2.14+ deprecation warning on `sslmode=require`). Use direct (non-pooler) URL for `drizzle-kit migrate`. |
| **Supabase Free** ([Supabase Billing](https://supabase.com/docs/guides/platform/billing), [Supabase Connect](https://supabase.com/docs/guides/database/connecting-to-postgres)) | Yes (PG 16); **perpetual free**, no card (2 active projects) | **500 MB** DB size (turns read-only if exceeded) | Shared CPU / ~500 MB RAM; **pauses after 7 days inactivity** (manual dashboard resume required) | Shared **Supavisor** pooler (Session mode port `5432`, Transaction mode port `6543`) | **Two incompatibilities with default setup:** (1) Direct DB hostname is **IPv6-only**, failing with `ipv4first` / IPv4-only hosts—must use IPv4 Supavisor **Session mode (`5432`)** (Transaction mode `6543` breaks prepared statements); (2) Uses custom CA (`prod-ca-2021.crt`), so `sslmode=verify-full` fails with `SELF_SIGNED_CERT_IN_CHAIN` unless `sslrootcert` / `NODE_EXTRA_CA_CERTS` or `uselibpqcompat=true&sslmode=require` is set. |
| **Render Postgres Free** ([Render Free](https://render.com/docs/free)) | Yes; **30-day expiring trial** (+ 14-day grace before deletion) | **1 GB** SSD | 256 MB RAM, shared CPU; **deleted after 30 days** unless upgraded | **100** max connections; **no managed PgBouncer** on Free tier | External URLs use public CAs (`sslmode=verify-full` works); internal Render URLs use self-signed certs (`sslmode=verify-full` fails—requires `uselibpqcompat=true&sslmode=require`). **Unusable past 30 days.** |
| **Koyeb Postgres Free** ([Koyeb Instances](https://www.koyeb.com/docs/run/instances)) | Yes; **perpetual free** (1 DB/org) | **1 GB** | **5 active compute hours/month** (1 GB RAM / 0.25 vCPU); sleeps after **5 min idle** | ~112 connections (`RAM / 9,531,392` formula) | Requires TLS (`sslmode=require`). **5 hrs/mo cap is too small** for a live web app unless traffic is near-zero. |
| **Aiven for PostgreSQL Free** ([Aiven Free Tier](https://aiven.io/docs/products/postgresql/concepts/pg-free-tier)) | Yes; **perpetual free**, no card (may power off on prolonged inactivity) | **1 GB** | 1 CPU / 1 GB RAM single-node VM | **20** max connections (with superuser/monitoring reserved); **no connection pooling** on Free | Requires Aiven project `ca.pem` for `verify-ca`/`verify-full`. With `pg.Pool({ connectionString })`, requires `sslrootcert=/path/to/ca.pem` (or `NODE_EXTRA_CA_CERTS`), plus low pool `max` (e.g., `<= 10`). |
| **Fly Managed Postgres (Developer)** ([Fly MPG Overview](https://fly.io/docs/mpg/overview/)) | Yes; **covered by $5/mo Free allowance** ($4/mo value, **card required**) | Volume-backed (within $5/mo allowance) | **Auto-pauses after 15 min** with 0 client connections; **8–15 s wake** | **20** max client connections; no PgBouncer on Developer tier | Fly internal/private networking or TLS; requires ~30 s `connectionTimeoutMillis` for cold wake and conservative `max` pool size. |

### Crucial `pg` v8.23.1 (`pg-connection-string@2.14.1`) & Scale-to-Zero Detail

Inspection of `pg-connection-string@2.14.1` in this repository confirms:
1. Passing `?sslmode=require` (without `uselibpqcompat=true`) emits a `SECURITY WARNING` and treats `require` as `verify-full`. Passing `?sslmode=verify-full` with **Neon** works cleanly with `apps/api/src/db/index.ts` as written (no code change, full TLS verification against Node's CA bundle).
2. **`pool.on("error", ...)` is missing in `apps/api/src/db/index.ts`:** When Neon (or Fly MPG) scales to zero after 5–15 minutes of inactivity, existing idle TCP connections held by `pg.Pool` are dropped. In `node-postgres`, an unhandled `error` event on an idle pooled client crashes the Node.js process (`Unhandled 'error' event`). Adding `pool.on("error", ...)` and a generous `connectionTimeoutMillis` (e.g., `10_000`–`30_000` ms) is essential before pairing `apps/api` with any scale-to-zero Postgres.

---

## 8. Recommended Follow-Up Hardening Before Production Deploy

1. **Add `pool.on("error", ...)` and `connectionTimeoutMillis` in `apps/api/src/db/index.ts`** so scale-to-zero database suspensions (Neon 5-min idle) do not crash `@hono/node-server`.
2. **Implement `STORAGE_PROVIDER=s3` with presigned client uploads** so 50 MB `Course Material` files survive container restarts/sleep and bypass Next.js proxy timeouts and 512 MB API RAM limits.
3. **Set `experimental.proxyTimeout` in `apps/web/next.config.ts`** (e.g., `120_000` ms) if self-hosting `next start`, to override Next.js 16's default 30 s proxy timeout.
4. **Configure Better Auth production env vars (`apps/api/src/lib/env.ts`):** Set `BETTER_AUTH_URL` and `BETTER_AUTH_TRUSTED_ORIGINS` to the public HTTPS `apps/web` origin, and consider enabling `advanced.trustedProxyHeaders: true` in `apps/api/src/lib/auth.ts`.

---

## References (Primary / Official Documentation)

- Vercel Plans & Limits: https://vercel.com/docs/accounts/plans/limits and https://vercel.com/docs/limits
- Next.js `proxyClientMaxBodySize` & Config: https://nextjs.org/docs/app/api-reference/next-config-js/proxyClientMaxBodySize
- Render Free Tier: https://render.com/docs/free
- Koyeb Instances & Free Tier: https://www.koyeb.com/docs/run/instances
- Fly.io Pricing: https://fly.io/docs/about/pricing/
- Fly Managed Postgres Overview: https://fly.io/docs/mpg/overview/
- Railway Pricing: https://docs.railway.app/pricing
- Cloudflare Workers Limits: https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare Hyperdrive: https://developers.cloudflare.com/hyperdrive/
- Oracle Cloud Infrastructure Always Free Resources: https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- Neon Plans: https://neon.com/docs/introduction/plans
- Neon Connection Pooling: https://neon.tech/docs/connect/connection-pooling
- Supabase Billing: https://supabase.com/docs/guides/platform/billing
- Supabase Connecting to Postgres: https://supabase.com/docs/guides/database/connecting-to-postgres
- Aiven for PostgreSQL Free Tier: https://aiven.io/docs/products/postgresql/concepts/pg-free-tier
- Better Auth Cookies & Options: https://better-auth.com/docs/concepts/cookies and https://better-auth.com/docs/reference/options
- PostgreSQL `libpq` SSL Modes: https://www.postgresql.org/docs/current/libpq-ssl.html#LIBPQ-SSL-SSLMODE-STATEMENTS
