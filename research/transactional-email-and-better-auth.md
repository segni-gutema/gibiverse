# Transactional Email Providers and Better Auth Verification & Password Reset Flows

Research for [Issue #132](https://github.com/segni-gutema/gibiverse/issues/132) (`segni-gutema/gibiverse`), evaluating free-tier transactional email providers, Better Auth v1.7.18 verification/reset mechanics, and local/CI testing strategies for Gibiverse's Hono + Vercel/Koyeb/Neon production stack ([Issue #122](https://github.com/segni-gutema/gibiverse/issues/122)).

---

## Executive Summary

- **Recommended primary transactional email provider:** **Resend** (Free plan: **$0/mo**, **3,000 emails/month**, **100 emails/day** cap, **no credit card required**, up to **3 verified custom domains**, HTTPS REST API over port 443 — compatible with Vercel and Koyeb).
  - **Custom domain prerequisite:** Resend's sandbox address (`onboarding@resend.dev`) **only delivers to your own Resend account email** and returns `403` for any other recipient. Sending verification/reset emails to real students requires verifying a custom domain via SPF/DKIM DNS records.
- **Best fallback / no-domain-warmup / higher daily burst alternative:** **Brevo** (**300 emails/day**, **no credit card required**, REST API + SMTP on port 587 — allowed on Koyeb, whereas port 25 is blocked; adds Brevo branding footer on Free plan and requires phone/OTP account validation and sender/domain DKIM+SPF setup).
- **Avoid for Gibiverse's no-card free tier:** **Postmark** Free Developer plan (only **100 emails/month** hard cap including sandbox messages, plus manual review rejecting free webmail signup addresses) and **Amazon SES** (credit card required for AWS account, legacy 12-month 3,000-email SES free tier retired for new customers in favor of general 6-month $200 credits, and starts in 200/day verified-recipients-only sandbox requiring manual production access approval).
- **Recommended Better Auth (`1.7.18`) configuration:**
  - Enable `emailAndPassword.requireEmailVerification: true`, `emailVerification.sendOnSignUp: true`, `emailVerification.sendOnSignIn: true`, `emailVerification.autoSignInAfterVerification: true`, and implement `emailVerification.sendVerificationEmail` + `emailAndPassword.sendResetPassword` using **`void sendEmail(...)`** (or `advanced.backgroundTasks.handler` if ever deployed on serverless) to prevent timing-based account enumeration.
  - Keep `BETTER_AUTH_URL` set to the public `apps/web` origin (e.g., `https://gibiverse.example.com`) and include it in `BETTER_AUTH_TRUSTED_ORIGINS` so generated `/api/auth/verify-email` and `/api/auth/reset-password/:token` links route through `apps/web`'s single-origin `/api/:path*` rewrite and pass Better Auth's `originCheck` middleware.
  - **Existing v1 unverified accounts:** Enabling `requireEmailVerification: true` immediately blocks existing `email_verified = false` credential accounts with HTTP `403` (`EMAIL_NOT_VERIFIED`). Either run a one-time backfill (`UPDATE "user" SET email_verified = true WHERE ...`) for trusted pre-migration v1 accounts or surface a "Resend verification email" UI for `EMAIL_NOT_VERIFIED` (`sendOnSignIn: true` also auto-resends on sign-in attempt).
  - **Google OAuth accounts:** Better Auth's built-in Google provider maps Google ID token `email_verified` -> `user.emailVerified`, and `emailAndPassword.requireEmailVerification` does **not** gate social OAuth sign-in. However, implicit account linking (`handleOAuthUserInfo`) blocks auto-linking a Google login onto an existing unverified local credential account (`requireLocalEmailVerified` defaults to `true`) unless the local email was verified first.
- **Recommended local dev & test strategy (zero live email in CI):**
  - **Local dev:** Docker **Mailpit** (`axllent/mailpit`) in `compose.yaml` (SMTP `localhost:1025`, Web UI + REST API `localhost:8025`) when testing real HTML/links visually, or a structured console/in-memory sink when `EMAIL_PROVIDER=console` (default when no API key is configured).
  - **Vitest unit/integration & Playwright E2E:** Use a **Mailpit REST API** (`GET /api/v1/messages`, `DELETE /api/v1/messages`) or a **non-production test sink** (or Better Auth's `testUtils` plugin in test-only instances), while avoiding live outbound Resend/Brevo calls in CI.

---

## 1. Gibiverse Codebase Grounding

Inspection of the current repository establishes the exact auth and deployment constraints:

- **Installed Better Auth version:** `better-auth@1.7.18` (`pnpm-workspace.yaml`, `pnpm-lock.yaml`).
- **Auth server setup ([apps/api/src/lib/auth.ts](file:///home/segni/gibiverse/apps/api/src/lib/auth.ts)):** Configures `drizzleAdapter` (`user`, `session`, `account`, `verification`), `emailAndPassword: { enabled: true }`, `socialProviders.google`, `baseURL: env.betterAuth.url`, `trustedOrigins: env.betterAuth.trustedOrigins`, and `secret: env.betterAuth.secret`. Neither `requireEmailVerification`, `emailVerification`, nor `sendResetPassword` is configured yet.
- **Database schema ([apps/api/src/db/schema/auth.ts](file:///home/segni/gibiverse/apps/api/src/db/schema/auth.ts)):** `user.emailVerified` (`boolean("email_verified").default(false).notNull()`) and the `verification` table (`id`, `identifier`, `value`, `expiresAt`) already exist and are migrated.
- **Single-origin `/api/*` proxy ([apps/web/next.config.ts](file:///home/segni/gibiverse/apps/web/next.config.ts), [apps/web/lib/auth-client.ts](file:///home/segni/gibiverse/apps/web/lib/auth-client.ts)):** Next.js rewrites `/api/:path*` to `${API_URL}/api/:path*`. `authClient` uses `window.location.origin` in the browser and `NEXT_PUBLIC_APP_URL || "http://localhost:3000"` on SSR.
- **Production stack ([Issue #122](https://github.com/segni-gutema/gibiverse/issues/122)):** Split PaaS (`apps/web` on Vercel Hobby, `apps/api` Hono v5 on Koyeb Free, PostgreSQL 16 on Neon Free), with `BETTER_AUTH_URL` and `BETTER_AUTH_TRUSTED_ORIGINS` set to the public `apps/web` origin.
- **Existing test expectations ([apps/api/test/integration/fixtures.ts](file:///home/segni/gibiverse/apps/api/test/integration/fixtures.ts), [apps/e2e/support/student.ts](file:///home/segni/gibiverse/apps/e2e/support/student.ts)):** Current API integration fixtures (`createAuthenticatedStudent`) and E2E helpers (`signUpStudentViaUi`) call `/api/auth/sign-up/email` and immediately expect a session cookie (`200` + `set-cookie`) and redirect to `/` without verifying the email first.

---

## 2. Free-Tier Transactional Email Provider Comparison

All provider facts below are verified against official provider documentation and pricing pages:

| Provider | Free Allowance | Credit Card Required? | Sandbox / Sender Restrictions | Custom Domain & DNS | Protocol & Koyeb/Vercel Compatibility |
| --- | --- | --- | --- | --- | --- |
| **Resend** | **3,000 emails/mo**, **100 emails/day** cap (resets 00:00 UTC); hard `429` on limit, no free overages ([Resend Pricing](https://resend.com/pricing), [Resend Quotas](https://resend.com/docs/knowledge-base/what-happens-if-i-reach-my-monthly-or-daily-limit)) | **No** | No approval queue, **but** built-in `onboarding@resend.dev` sender **only delivers to your own Resend account email** (`403` for external recipients). Special test sinks (`delivered@resend.dev`, `bounced@resend.dev`, `complained@resend.dev`) ([Resend Test Emails](https://resend.com/docs/dashboard/emails/send-test-emails)) | Up to **3 verified domains** on Free plan; requires SPF + DKIM DNS verification to send to real users ([Resend Domains](https://resend.com/docs/dashboard/domains/introduction)) | HTTPS REST API (`443`) + `resend` SDK or SMTP (`587`/`465`). Works on both Vercel & Koyeb |
| **Brevo** | **300 emails/day** (~9,000/mo) shared across transactional + marketing; holds up to **1,000** queued transactional emails on overflow; includes Brevo footer branding ([Brevo Pricing](https://www.brevo.com/pricing/), [Brevo Free Plan Limits](https://help.brevo.com/hc/en-us/articles/209464765)) | **No** | No separate sandbox mode, but requires **account validation** (often SMS/phone OTP verification) and sender OTP validation; test sends consume the 300/day quota ([Brevo Validation](https://help.brevo.com/hc/en-us/articles/209467485)) | Supports custom domain authentication (DKIM + SPF/DMARC DNS records) on Free plan ([Brevo Domain Auth](https://help.brevo.com/hc/en-us/articles/12163873383186)) | HTTPS REST API (`443`) + SMTP (`587`, allowed by Koyeb; port 25 is blocked on Koyeb — [Koyeb Networking](https://www.koyeb.com/docs/run/networking)) |
| **Postmark** | **100 emails/month** Developer plan (never expires; hard stop, no overages; sandbox sends count toward the 100/mo cap) ([Postmark Pricing](https://postmarkapp.com/pricing)) | **No** | Requires **manual account vetting/approval** (~24 h weekdays) and typically rejects generic free webmail signup addresses; sandbox servers (`test@blackhole.postmarkapp.com`) still count against 100/mo ([Postmark Sandbox](https://postmarkapp.com/developer/user-guide/sandbox-mode)) | Verified Sender Signature or custom domain (DKIM/SPF) required before sending to external recipients ([Postmark Domains](https://postmarkapp.com/support/articles/1046-how-do-i-verify-a-domain)) | HTTPS REST API (`443`) + SMTP (`587`). **Too small (100/mo)** for active student registration + resets |
| **Amazon SES** | **No permanent free tier for new accounts** (legacy 12-mo 3,000/mo SES free tier retired for new customers; uses general AWS 6-mo **$200 Free Tier credits**; pay-as-you-go **$0.10 / 1,000** à la carte or **$0.16 / 1,000** Essentials default) ([AWS SES Pricing](https://aws.amazon.com/ses/pricing/)) | **Yes** (AWS account signup requires valid credit/debit card) | Starts in **SES Sandbox** per region: **200 emails/24 h**, **1 email/sec**, **verified recipient emails/domains only**. Must submit a **Production Access Request** for review ([AWS SES Sandbox](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html)) | Domain identity verification (DKIM/SPF/DMARC) required for production sending | HTTPS API (`@aws-sdk/client-sesv2`) or SMTP (`587`/`465`). High friction (card + sandbox approval + no permanent free tier) |

### Provider Recommendation for Gibiverse

1. **Production default: Resend** — Cleanest developer ergonomics (native TypeScript `resend` SDK or plain `fetch("https://api.resend.com/emails")`), no credit card, **3,000 emails/mo (100/day)** covers early-stage university student sign-ups and password resets, and HTTPS port 443 avoids SMTP port/connection-pool issues on Koyeb/Vercel.
2. **Constraint to flag early:** Resend **cannot** send to external student emails from `onboarding@resend.dev` — Gibiverse needs an owned domain (e.g., `noreply@gibiverse.<tld>`) with DNS access to add Resend's SPF/DKIM records before turning on `requireEmailVerification: true` in production.
3. **Backup option: Brevo** — If daily bursts exceed 100/day (up to 300/day) before upgrading to a paid tier, Brevo's REST API (`POST https://api.brevo.com/v3/smtp/email`) requires no card and works identically behind a thin `EmailProvider` interface.

---

## 3. Better Auth (`v1.7.18`) Verification & Password Reset Behavior

Verified against both [Better Auth official docs](https://www.better-auth.com/docs/authentication/email-password) ([Email concepts](https://www.better-auth.com/docs/concepts/email)) and the installed `better-auth@1.7.18` implementation in `apps/api/node_modules/better-auth/dist/`:

### 3.1 Option Semantics & Token Mechanics

1. **`emailAndPassword.requireEmailVerification`** (`boolean`, default `false`):
   - **On sign-up (`POST /api/auth/sign-up/email`):** Creates the user with `emailVerified: false`, skips session creation (`token: null` in response, no `Set-Cookie`), and returns a **synthetic user response** if the email already exists (anti-enumeration protection; triggers `onExistingUserSignUp` if configured).
   - **On sign-in (`POST /api/auth/sign-in/email`):** Verifies the password first, then if `!user.emailVerified`, rejects with HTTP **`403`** and error code **`EMAIL_NOT_VERIFIED`** without setting a session cookie.
   - **Important:** `emailAndPassword.requireEmailVerification` **does not** gate social OAuth logins (`google`).
2. **`emailVerification` options:**
   - `sendVerificationEmail: async ({ user, url, token }, request) => Promise<void>`: Invoked whenever a verification email is triggered.
   - `sendOnSignUp` (`boolean | undefined`, default `undefined`): When `undefined`, Better Auth evaluates `sendOnSignUp ?? requireEmailVerification`, so enabling `requireEmailVerification: true` automatically sends on sign-up unless `sendOnSignUp: false` is set.
   - `sendOnSignIn` (`boolean`, default `false`): When `true`, an unverified user attempting `signIn.email` automatically triggers a fresh verification email before returning `403 EMAIL_NOT_VERIFIED`. (Note: `POST /api/auth/send-verification-email` also exists for an explicit "Resend verification email" button and enforces a 500 ms minimum response floor when unauthenticated to prevent email enumeration.)
   - `autoSignInAfterVerification` (`boolean`, default `false`): When `true`, clicking `GET /api/auth/verify-email?token=...&callbackURL=...` verifies the user, runs `beforeEmailVerification`/`afterEmailVerification` hooks, creates a session, sets the `better-auth.session_token` cookie, and redirects to `callbackURL`.
   - `expiresIn` (`number`, default `3600` seconds = 1 hour): Verification tokens are signed **HS256 JWTs** (signed with `BETTER_AUTH_SECRET`, containing `{ email, userId }`), not stored in the `verification` table.
3. **`emailAndPassword` password reset options:**
   - `sendResetPassword: async ({ user, url, token }, request) => Promise<void>`: Required to enable password resets (if omitted, `POST /api/auth/request-password-reset` returns `400 RESET_PASSWORD_DISABLED`).
   - `resetPasswordTokenExpiresIn` (`number`, default `3600` seconds = 1 hour): Reset tokens are **24-char random IDs** stored in the Postgres `verification` table with `identifier = "reset-password:${token}"` and `value = user.id`.
   - `revokeSessionsOnPasswordReset` (`boolean`, default `false`): Recommended **`true`** so resetting a compromised password invalidates existing active sessions transactionally.
   - `onPasswordReset: async ({ user }, request) => Promise<void>`: Optional post-reset audit/notification hook.
   - **Timing-attack mitigation:** Better Auth docs recommend firing `sendEmail(...)` without awaiting (`void sendEmail(...)`) inside `sendVerificationEmail` and `sendResetPassword` on long-lived Node servers (like Koyeb `@hono/node-server`) so HTTP response times do not leak whether an email exists. (If `apps/api` ever moves to serverless functions, pass `waitUntil` to `advanced.backgroundTasks.handler` instead of bare `void`.)

### 3.2 Two-Step Reset Flow & Single-Origin `/api/auth/*` Rewrite Behavior

- **Verification link URL:** `${ctx.context.baseURL}/verify-email?token=<jwt>&callbackURL=<encoded>`
- **Password reset link URL:** `${ctx.context.baseURL}/reset-password/<token>?callbackURL=<encoded>`
  - Clicking this hits `GET /api/auth/reset-password/:token?callbackURL=/reset-password`.
  - Better Auth validates the token in Postgres (`verification` table) and `callbackURL` via `originCheck`, then redirects to `/reset-password?token=<token>` (or `?error=INVALID_TOKEN` if expired/invalid).
  - The Next.js `/reset-password` page submits `{ newPassword, token }` to `POST /api/auth/reset-password` via `authClient.resetPassword(...)`, which atomically consumes the single-use token and updates `account.password`.
- **Single-origin rewrite (`apps/web/next.config.ts`) interaction:**
  1. `ctx.context.baseURL` includes `/api/auth` automatically (when `BETTER_AUTH_URL` has no path, `getBaseURL` appends `/api/auth`). Therefore, setting `BETTER_AUTH_URL="https://gibiverse.example.com"` (the public `apps/web` origin) makes email links point to `https://gibiverse.example.com/api/auth/verify-email?...` and `https://gibiverse.example.com/api/auth/reset-password/...`, which seamlessly proxy through `apps/web`'s `/api/:path*` rewrite to `apps/api`.
  2. Both `GET /api/auth/verify-email` and `POST /api/auth/request-password-reset` / `GET /api/auth/reset-password/:token` run `originCheck` on `callbackURL` / `redirectTo`. Relative paths (e.g., `"/"`, `"/reset-password"`) are allowed, and full URLs must match `BETTER_AUTH_URL` or `BETTER_AUTH_TRUSTED_ORIGINS`.

### 3.3 Existing Unverified v1 Accounts & Google OAuth Accounts

1. **Existing unverified v1 accounts:**
   - All v1 credential registrations created rows with `user.email_verified = false`.
   - Turning on `requireEmailVerification: true` **immediately prevents those existing students from signing in** (`403 EMAIL_NOT_VERIFIED`).
   - **Recommended transition plan:** Decide before rollout whether to (a) run a one-time SQL migration setting `email_verified = true` for pre-cutoff v1 accounts so existing students are not locked out, or (b) keep `email_verified = false` and guide them through the `EMAIL_NOT_VERIFIED` UI + `sendOnSignIn: true` / `authClient.sendVerificationEmail()` flow.
2. **Google OAuth accounts (`socialProviders.google`):**
   - **Email verification claim:** Better Auth's built-in Google provider decodes the Google ID token and sets `emailVerified: user.email_verified` (`@better-auth/core/dist/social-providers/google.mjs`). Google-created users therefore get `emailVerified = true` automatically when Google confirms it.
   - **No gating by `emailAndPassword.requireEmailVerification`:** Google OAuth sign-in is not blocked by `emailAndPassword.requireEmailVerification`. (Per-provider `socialProviders.google.requireEmailVerification` exists separately and defaults to `false`.)
   - **Implicit account linking edge case (`handleOAuthUserInfo`):** By default in Better Auth v1.7.18 (`requireLocalEmailVerified ?? true`), if a student first signed up with email/password (`emailVerified = false`) and later clicks "Continue with Google" using the same email, Better Auth **refuses automatic account linking** (`error: "account not linked"`) because the local account is unverified — preventing pre-hijacking of unverified email accounts. Once the local email is verified (or `account.accountLinking.trustedProviders: ["google"]` is configured alongside verified local emails), linking succeeds and sets `emailVerified = true`.

---

## 4. Local Development, Vitest & Playwright E2E Testing Strategies

Gibiverse's CI (`.github/workflows/ci.yml`) runs Vitest unit/integration tests and Playwright E2E tests against PostgreSQL 16 with **no external email credentials or outbound SMTP**.

| Environment | Recommended Mechanism | How Links/Tokens Are Inspected | Pros / Trade-offs |
| --- | --- | --- | --- |
| **Local dev (human testing)** | **Mailpit** (`axllent/mailpit` in `compose.yaml`, SMTP `1025`, UI/API `8025`) **or** `console` sink fallback when `EMAIL_PROVIDER=console` | Open `http://localhost:8025` to preview rendered HTML and click verification/reset links | Zero cost, works offline, renders real HTML/text emails, zero risk of emailing real addresses |
| **Vitest unit & integration (`apps/api/test/**`)** | **In-memory / injectable `EmailProvider` sink** (passed into `createAuth()` / `emailSender` module) | Assert `capturedEmails` array contains `{ to, subject, html, url, token }` and call `/api/auth/verify-email?token=...` or `/api/auth/reset-password` directly via `app.request()` | Deterministic, millisecond speed, works in `app.request()` without TCP/Docker overhead |
| **Playwright E2E (`apps/e2e/tests/**`)** | **Option 1 (Recommended for CI simplicity):** Non-production `EMAIL_PROVIDER=sink` (or file/memory sink exposed via `if (!env.isProduction)` test endpoint, matching existing `/api/test-protected` pattern in `apps/api/src/app.ts`) **or** **Option 2:** Mailpit Docker service in CI queried via `GET http://localhost:8025/api/v1/messages` | Playwright fetches the latest verification/reset `url` (or extracts link from Mailpit `/api/v1/message/{id}/html`) and navigates the browser (`page.goto(url)`) to test the full browser UX | Option 1 requires no extra CI service container; Option 2 tests real Nodemailer/SMTP serialization end-to-end |
| **Existing test helpers impact** | Update `apps/api/test/integration/fixtures.ts` (`createAuthenticatedStudent`) & `apps/e2e/support/student.ts` (`signUpStudentViaUi`) | Once `requireEmailVerification: true` is turned on, `signUp` returns `token: null` and no session cookie; existing fixtures must verify via the captured token/link (or seed `emailVerified: true` via DB / `testUtils` for non-auth tests) | Keeps existing course-material and Q&A E2E suites fast while testing real verification in `auth.spec.ts` |

### Key Implementation Takeaway: Abstract an `EmailProvider` Interface

Mirroring Gibiverse's existing `StorageProvider` (`local` vs. `s3`) pattern in `apps/api/src/storage/`, introduce a minimal `EmailProvider` (`send({ to, subject, html, text })`) configured via `env.ts`:
- `EMAIL_PROVIDER=console` (default in dev/test if unconfigured): logs structured JSON/URL to stdout or an in-memory test sink.
- `EMAIL_PROVIDER=smtp` (`SMTP_HOST=localhost`, `SMTP_PORT=1025`): sends via `nodemailer` to Mailpit in local dev or CI E2E.
- `EMAIL_PROVIDER=resend` (`RESEND_API_KEY`, `EMAIL_FROM`): sends via Resend HTTPS API (`POST https://api.resend.com/emails`) in production.

*(Note: Better Auth's `testUtils({ captureOTP: true })` plugin is useful for unit/integration factories and OTP flows, but Better Auth's default email verification uses signed JWT links and password reset uses `reset-password:<token>` database rows, so an injectable `EmailProvider` sink or Mailpit REST API cleanly covers both link-based flows without coupling `auth.ts` to test plugins.)*

---

## References (Primary / Official Sources)

- Resend Pricing: https://resend.com/pricing
- Resend Daily/Monthly Limits: https://resend.com/docs/knowledge-base/what-happens-if-i-reach-my-monthly-or-daily-limit
- Resend Test Emails (`resend.dev`): https://resend.com/docs/dashboard/emails/send-test-emails
- Resend Domains & DNS Verification: https://resend.com/docs/dashboard/domains/introduction
- Brevo Pricing: https://www.brevo.com/pricing/
- Brevo Free Plan Limits: https://help.brevo.com/hc/en-us/articles/209464765-About-Brevo-pricing-plans
- Brevo Domain Authentication: https://help.brevo.com/hc/en-us/articles/12163873383186-Authenticate-your-domain-with-Brevo-Brevo-code-DKIM-record-DMARC-record
- Postmark Pricing: https://postmarkapp.com/pricing
- Postmark Sandbox Mode: https://postmarkapp.com/developer/user-guide/sandbox-mode
- Postmark Domain Verification: https://postmarkapp.com/support/articles/1046-how-do-i-verify-a-domain
- Amazon SES Pricing: https://aws.amazon.com/ses/pricing/
- Amazon SES Production Access & Sandbox: https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html
- Koyeb Outbound Port Restrictions (Port 25 blocked, 587/465 allowed): https://www.koyeb.com/docs/run/networking
- Better Auth Email & Password: https://www.better-auth.com/docs/authentication/email-password
- Better Auth Email Concepts: https://www.better-auth.com/docs/concepts/email
- Better Auth Google Authentication: https://www.better-auth.com/docs/authentication/google
- Better Auth Users & Accounts (Account Linking): https://www.better-auth.com/docs/concepts/users-accounts
- Better Auth Reference Options: https://www.better-auth.com/docs/reference/options
- Better Auth Test Utils Plugin: https://www.better-auth.com/docs/plugins/test-utils
- Mailpit Documentation & REST API v1: https://mailpit.axllent.org/docs/ and https://mailpit.axllent.org/docs/api-v1/
- Nodemailer SMTP Transport: https://nodemailer.com/smtp/
