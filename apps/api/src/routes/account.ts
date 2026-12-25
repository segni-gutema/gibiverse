import { Hono, type Context } from "hono"
import { zValidator } from "@hono/zod-validator"
import { isAPIError } from "better-auth/api"
import {
  deleteAccountPasswordSchema,
  setPasswordSchema,
} from "@gibiverse/shared/validation"
import { validationErrorHandler } from "../lib/validation.js"
import { requireAuth, type AuthProvider } from "../middleware/auth.js"
import type { AccountModule } from "../modules/account/index.js"

function mapBetterAuthErrorStatus(
  statusCode: number | string | undefined
): 400 | 401 | 403 | 404 | 409 | 500 {
  if (statusCode === 400 || statusCode === "BAD_REQUEST") return 400
  if (statusCode === 401 || statusCode === "UNAUTHORIZED") return 401
  if (statusCode === 403 || statusCode === "FORBIDDEN") return 403
  if (statusCode === 404 || statusCode === "NOT_FOUND") return 404
  if (statusCode === 409 || statusCode === "CONFLICT") return 409
  return 500
}

/**
 * Immediate password-verified deletion for credential Users (Better Auth
 * always sends a verification email when sendDeleteAccountVerification is set,
 * even when password is provided). Passwordless Google-only Users fall through
 * to Better Auth's sendDeleteAccountVerification email link flow.
 */
export function createAuthDeleteUserHandler(deps: {
  auth: AuthProvider
  account: AccountModule
}) {
  const { auth, account } = deps

  return async (c: Context) => {
    const contentType = c.req.header("content-type") ?? ""
    if (contentType.includes("application/json")) {
      const rawBody = (await c.req.raw
        .clone()
        .json()
        .catch(() => null)) as Record<string, unknown> | null

      if (
        rawBody &&
        "password" in rawBody &&
        rawBody.password !== undefined &&
        !("token" in rawBody && rawBody.token)
      ) {
        const session = await auth.api.getSession({
          headers: c.req.raw.headers,
        })
        if (!session) {
          return c.json({ error: "Unauthorized" }, 401)
        }

        const parsed = deleteAccountPasswordSchema.safeParse({
          password: rawBody.password,
        })
        if (!parsed.success) {
          return c.json(
            {
              error:
                parsed.error.issues[0]?.message ??
                "Current password is required",
            },
            400
          )
        }

        if (!auth.api.verifyPassword || !auth.api.deleteUser) {
          return c.json({ error: "Account deletion is unavailable" }, 500)
        }

        try {
          await auth.api.verifyPassword({
            body: { password: parsed.data.password },
            headers: c.req.raw.headers,
          })
        } catch (error) {
          if (isAPIError(error)) {
            const code = error.body?.code ?? "INVALID_PASSWORD"
            const message =
              code === "INVALID_PASSWORD"
                ? "Incorrect password."
                : code === "CREDENTIAL_ACCOUNT_NOT_FOUND"
                  ? "No password is set for this account. Confirm deletion via email instead."
                  : error.message || "Password verification failed."
            return c.json({ error: message, message, code }, 400)
          }
          throw error
        }

        const token = await account.issueDeleteAccountToken(session.user.id)

        try {
          const result = await auth.api.deleteUser({
            body: { token },
            headers: c.req.raw.headers,
            returnHeaders: true,
          })
          const headers = new Headers()
          if (
            result &&
            typeof result === "object" &&
            "headers" in result &&
            result.headers instanceof Headers
          ) {
            result.headers.forEach((value, key) => {
              headers.append(key, value)
            })
          }
          headers.set("Content-Type", "application/json")
          headers.set("Cache-Control", "private, no-store")
          return new Response(
            JSON.stringify({ success: true, message: "User deleted" }),
            { status: 200, headers }
          )
        } catch (error) {
          if (isAPIError(error)) {
            return c.json(
              {
                error: error.message || "Could not delete account.",
                code: error.body?.code,
              },
              400
            )
          }
          throw error
        }
      }
    }

    return auth.handler(c.req.raw)
  }
}

export function createAccountRoutes() {
  return new Hono().post(
    "/set-password",
    requireAuth,
    zValidator(
      "json",
      setPasswordSchema,
      validationErrorHandler("Invalid password")
    ),
    async (c) => {
      const activeAuth = c.get("auth")
      if (!activeAuth?.api.setPassword) {
        return c.json({ error: "Password setup is unavailable" }, 500)
      }

      const { newPassword } = c.req.valid("json")

      try {
        await activeAuth.api.setPassword({
          body: { newPassword },
          headers: c.req.raw.headers,
        })
        return c.json({ status: true }, 200)
      } catch (error) {
        if (isAPIError(error)) {
          const code = error.body?.code
          if (code === "PASSWORD_ALREADY_SET") {
            return c.json(
              { error: "A password is already set for this account." },
              409
            )
          }
          return c.json(
            { error: error.message || "Could not set password." },
            mapBetterAuthErrorStatus(error.statusCode ?? error.status)
          )
        }
        throw error
      }
    }
  )
}
