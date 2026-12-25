import { Hono } from "hono"
import { HTTPException } from "hono/http-exception"
import { auth as defaultAuth, createAuth } from "./lib/auth.js"
import { env } from "./lib/env.js"
import type { Db } from "./lib/result.js"
import {
  requireAuth,
  optionalAuth,
  type AuthProvider,
} from "./middleware/auth.js"
import defaultDb from "./db/index.js"
import {
  defaultEmailProvider,
  isSinkEmailProvider,
  type EmailProvider,
} from "./email/index.js"
import { createAcademic } from "./modules/academic/index.js"
import { createAccount } from "./modules/account/index.js"
import { createCourseMaterials } from "./modules/course-materials/index.js"
import { createDashboard } from "./modules/dashboard/index.js"
import { createQa } from "./modules/qa/index.js"
import { createSearch } from "./modules/search/index.js"
import { createOverview } from "./modules/overview/index.js"
import { createStorage, type StorageProvider } from "./storage/index.js"
import { createAcademicRoutes } from "./routes/academic.js"
import {
  createAccountRoutes,
  createAuthDeleteUserHandler,
} from "./routes/account.js"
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
  const account = createAccount({ db: resolvedDb })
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

  app.post(
    "/api/auth/delete-user",
    createAuthDeleteUserHandler({ auth: resolvedAuth, account })
  )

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

  // Public root & lightweight liveness health check (for Railway)
  app.get("/", (c) => {
    return c.text("Hello Hono!")
  })

  app.get("/health", (c) => {
    return c.json({ status: "ok" })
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
