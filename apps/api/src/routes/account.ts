import { Hono } from "hono"
import { zValidator } from "@hono/zod-validator"
import { isAPIError } from "better-auth/api"
import { setPasswordSchema } from "@gibiverse/shared/validation"
import { validationErrorHandler } from "../lib/validation.js"
import { requireAuth } from "../middleware/auth.js"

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
