import crypto from "node:crypto"
import { Hono } from "hono"
import { HTTPException } from "hono/http-exception"
import { isAPIError } from "better-auth/api"
import { deleteAccountPasswordSchema } from "@gibiverse/shared/validation"
import { auth as defaultAuth, createAuth } from "./lib/auth.js"
import { env } from "./lib/env.js"
import type { Db } from "./lib/result.js"
import {
  requireAuth,
  optionalAuth,
  type AuthProvider,
} from "./middleware/auth.js"
import defaultDb from "./db/index.js"
import * as schema from "./db/schema/index.js"
import {
  defaultEmailProvider,
  isSinkEmailProvider,
  type EmailProvider,
} from "./email/index.js"
import { createAcademic } from "./modules/academic/index.js"
import { createCourseMaterials } from "./modules/course-materials/index.js"
import { createDashboard } from "./modules/dashboard/index.js"
import { createQa } from "./modules/qa/index.js"
import { createSearch } from "./modules/search/index.js"
import { createOverview } from "./modules/overview/index.js"
import { createStorage, type StorageProvider } from "./storage/index.js"
import { createAcademicRoutes } from "./routes/academic.js"
import { createAccountRoutes } from "./routes/account.js"
import { createDashboardRoutes } from "./routes/dashboard.js"
import { createQuestionRoutes } from "./routes/questions.js"
import { createCourseMaterialRoutes } from "./routes/course-materials.js"
import { createFileRoutes } from "./routes/files.js"
import { createSearchRoutes } from "./routes/search.js"
import { createOverviewRoutes } from "./routes/overview.js"

export type AppDeps = {
  db?: Db
  auth?: AuthProvider
  storage?: StorageProvider
  email?: EmailProvider
}

export function createApp(deps: AppDeps = {}) {
  const resolvedDb = deps.db ?? defaultDb
  const resolvedEmail = deps.email ?? defaultEmailProvider
  const resolvedAuth =
    deps.auth ??
    (deps.db || deps.email
      ? createAuth({ db: resolvedDb, email: resolvedEmail })
      : defaultAuth)
  const resolvedStorage = deps.storage ?? createStorage()

  // Compose domain modules
  const academic = createAcademic({ db: resolvedDb })
  const courseMaterials = createCourseMaterials({
    db: resolvedDb,
    storage: resolvedStorage,
    signingSecret: env.betterAuth.secret,
  })
  const dashboard = createDashboard({
    db: resolvedDb,
    storage: resolvedStorage,
  })
  const qa = createQa({
    db: resolvedDb,
    storage: resolvedStorage,
    signingSecret: env.betterAuth.secret,
  })
  const search = createSearch({ db: resolvedDb })
  const overview = createOverview({ db: resolvedDb })

  const app = new Hono()

  app.use("/api/*", async (c, next) => {
    c.set("auth", resolvedAuth)
    await next()
    try {
      c.res.headers.set("Cache-Control", "private, no-store")
    } catch {
      const headers = new Headers(c.res.headers)
      headers.set("Cache-Control", "private, no-store")
      c.res = new Response(c.res.body, {
        status: c.res.status,
        statusText: c.res.statusText,
        headers,
      })
    }
  })

  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      return c.json({ error: err.message }, err.status)
    }

    console.error("Unhandled API error:", err)
    return c.json({ error: "Internal server error" }, 500)
  })

  // Immediate password-verified deletion for credential Users (Better Auth
  // always sends a verification email when sendDeleteAccountVerification is set,
  // even when password is provided). Passwordless Google-only Users fall through
  // to Better Auth's sendDeleteAccountVerification email link flow.
  app.post("/api/auth/delete-user", async (c) => {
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
        const session = await resolvedAuth.api.getSession({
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

        if (!resolvedAuth.api.verifyPassword || !resolvedAuth.api.deleteUser) {
          return c.json({ error: "Account deletion is unavailable" }, 500)
        }

        try {
          await resolvedAuth.api.verifyPassword({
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

        const token = crypto.randomBytes(16).toString("hex")
        await resolvedDb.insert(schema.verification).values({
          id: crypto.randomUUID(),
          identifier: `delete-account-${token}`,
          value: session.user.id,
          expiresAt: new Date(Date.now() + 60_000),
        })

        try {
          const result = await resolvedAuth.api.deleteUser({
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

    return resolvedAuth.handler(c.req.raw)
  })

  // Mount Better Auth router
  app.on(["POST", "GET"], "/api/auth/*", (c) => {
    return resolvedAuth.handler(c.req.raw)
  })

  // Mount chained API routes for full RPC type inference
  const routes = app
    .route("/api", createAcademicRoutes({ academic }))
    .route("/api/account", createAccountRoutes())
    .route("/api/dashboard", createDashboardRoutes({ dashboard }))
    .route(
      "/api/course-materials",
      createCourseMaterialRoutes({ courseMaterials })
    )
    .route("/api/questions", createQuestionRoutes({ qa }))
    .route("/api/files", createFileRoutes({ storage: resolvedStorage }))
    .route("/api/search", createSearchRoutes({ search }))
    .route("/api/overview", createOverviewRoutes({ overview }))

  // Public root
  app.get("/", (c) => {
    return c.text("Hello Hono!")
  })

  // Non-production test fixture endpoints
  if (!env.isProduction) {
    // Protected mutation endpoint using requireAuth
    app.post("/api/test-protected", requireAuth, (c) => {
      const user = c.get("user")
      return c.json({
        success: true,
        studentId: user?.id,
      })
    })

    // Public read endpoint using optionalAuth
    app.get("/api/test-public", optionalAuth, (c) => {
      const user = c.get("user")
      return c.json({
        authenticated: !!user,
        student: user
          ? { id: user.id, email: user.email, name: user.name }
          : null,
      })
    })

    // Non-production email sink inspection endpoints for E2E & integration tests
    app.get("/api/test-emails", (c) => {
      if (!isSinkEmailProvider(resolvedEmail)) {
        return c.json({ error: "Email sink is not enabled" }, 404)
      }
      const to = c.req.query("to")?.trim().toLowerCase()
      const messages = resolvedEmail.getMessages()
      const emails = to
        ? messages.filter((m) => m.to.toLowerCase() === to)
        : messages
      return c.json({ emails })
    })

    app.delete("/api/test-emails", (c) => {
      if (!isSinkEmailProvider(resolvedEmail)) {
        return c.json({ error: "Email sink is not enabled" }, 404)
      }
      resolvedEmail.clear()
      return c.body(null, 204)
    })
  }

  return routes
}

export type AppType = ReturnType<typeof createApp>

export const app = createApp()
export const routes = app

export { requireAuth, optionalAuth }
export default app
