# Transactional EmailProvider and Better Auth authentication hardening

Date: 2026-12-21
Status: Accepted

## Context

v1 had no email verification or password reset. v2 needs real inbox verification, self-service password reset, and email-confirmed account deletion on the zero-payment stack from ADR 0012, without live outbound email in local development, Vitest, or Playwright E2E. Locked in [Decide auth hardening rules for email verification, password reset, and existing accounts](https://github.com/segni-gutema/gibiverse/issues/139), building on [Research transactional email providers and Better Auth verification/reset flows](https://github.com/segni-gutema/gibiverse/issues/132).

## Decision

- **`EmailProvider` abstraction:** Define an `EmailProvider` interface (`send({ to, subject, html, text })`) mirroring `StorageProvider`, selected by `EMAIL_PROVIDER`:
  - `brevo`: initial production default while no custom domain is attached — Brevo HTTPS API (`POST https://api.brevo.com/v3/smtp/email`, 300 emails/day free, no card, works with Railway Free's HTTPS-only outbound policy, single-sender verification; accepts shared `@brevosend.com` routing, footer branding, and spam-folder risk until custom-domain DKIM/SPF/DMARC records exist).
  - `resend`: config-only swap once a custom domain is verified — HTTPS API (`POST https://api.resend.com/emails`, 3,000/month, 100/day free, no card).
  - `smtp`: Nodemailer transport for local Mailpit.
  - `console`: default local-dev fallback when unconfigured.
  - `sink`: non-production in-memory capture for Playwright E2E and Vitest.
- **Production startup validation:** In `NODE_ENV=production`, fail startup immediately if `EMAIL_PROVIDER` is `console` or `sink`, if `EMAIL_FROM` is missing, or if the active provider's API key (`BREVO_API_KEY` or `RESEND_API_KEY`) is missing. Declare `EMAIL_PROVIDER`, `EMAIL_FROM`, `BREVO_API_KEY`, `RESEND_API_KEY`, `SMTP_HOST`, and `SMTP_PORT` in `turbo.json` (`env` and `passThroughEnv`).
- **Email verification policy:** Configure Better Auth with `emailAndPassword.requireEmailVerification: true`, `emailVerification.sendOnSignUp: true`, `sendOnSignIn: true`, `autoSignInAfterVerification: true`, and `expiresIn: 86400` (24 hours). Leave existing v1 `email_verified = false` credential rows unverified so every active credential Account verifies a real inbox on next sign-in; seed/test helpers explicitly mark seeded test Users verified. Google OAuth remains un-gated by `requireEmailVerification` (auto-verified from Google's `email_verified` claim), while Better Auth's default `requireLocalEmailVerified: true` prevents implicit linking onto an unverified credential Account.
- **Two-step password reset:** Enable `POST /api/auth/request-password-reset` -> `GET /api/auth/reset-password/:token` -> `/reset-password` -> `POST /api/auth/reset-password`, with `revokeSessionsOnPasswordReset: true` and `resetPasswordTokenExpiresIn: 3600` (1 hour). Dispatch verification, reset, and delete-account emails with `void sendEmail(...)` plus server-side error logging (in `sendVerificationEmail`, `sendResetPassword`, and `sendDeleteAccountVerification`) to avoid timing-based account enumeration on Railway Free's long-lived Node process.
- **Web auth UX and route guards:** `/sign-up` shows an inline "Check your email" state with target email, a "Resend verification email" button (`authClient.sendVerificationEmail`, 60-second cooldown), and a link to `/sign-in`, forwarding `callbackUrl` as `callbackURL` for post-verification auto-sign-in. `/sign-in` adds a "Forgot password?" link and, on Better Auth `403 EMAIL_NOT_VERIFIED`, a verification prompt with resend button. `/forgot-password` calls `authClient.requestPasswordReset({ email, redirectTo: "/reset-password" })` and always shows a generic confirmation. `/reset-password` handles `?token=...` and `?error=INVALID_TOKEN`, submits `{ newPassword, token }` via `authClient.resetPassword`, and redirects to `/sign-in?reset=success`. Keep `/forgot-password` and `/reset-password` public in `apps/web/proxy.ts` (neither protected nor redirected for signed-in sessions).
- **Dev and CI email sinks:** Add Mailpit (`axllent/mailpit`, SMTP `1025`, web UI `8025`) to `compose.yaml` with `EMAIL_PROVIDER=smtp`; `console` remains the zero-Docker fallback. Vitest uses an injectable in-memory `EmailProvider` sink passed to `createAuth()` / `createApp()`. Playwright uses `EMAIL_PROVIDER=sink` with `GET /api/test-emails` and `DELETE /api/test-emails` guarded by `!env.isProduction`; non-auth E2E fixtures seed verified Users directly in PostgreSQL.

## Consequences

- Credential Users cannot sign in until they verify their inbox, and existing v1 Accounts are deliberately routed through verification on next sign-in.
- Google OAuth sign-in keeps working without an extra verification step and cannot hijack unverified credential Accounts.
- Password reset invalidates existing sessions and uses short-lived tokens.
- Brevo works immediately without a custom domain, then Resend becomes a config-only swap; local and CI runs never send live email.
- Non-blocking email dispatch avoids timing leaks, at the cost of logging send failures rather than surfacing them to requests.
