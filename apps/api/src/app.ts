import { Hono } from "hono"
import { HTTPException } from "hono/http-exception"
import { auth as defaultAuth } from "./lib/auth.js"
import { env } from "./lib/env.js"
import type { Db } from "./lib/result.js"
import {
  requireAuth,
  optionalAuth,
  type AuthProvider,
} from "./middleware/auth.js"
import defaultDb from "./db/index.js"
import type { EmailProvider } from "./email/types.js"
import { createAcademic } from "./modules/academic/index.js"
import { createCourseMaterials } from "./modules/course-materials/index.js"
import { createQa } from "./modules/qa/index.js"
import { createVoting } from "./modules/voting/index.js"
import { createSearch } from "./modules/search/index.js"
import { createOverview } from "./modules/overview/index.js"
import { createStorage, type StorageProvider } from "./storage/index.js"
import { createAcademicRoutes } from "./routes/academic.js"
import { createQuestionRoutes } from "./routes/questions.js"
import { createCourseMaterialRoutes } from "./routes/course-materials.js"
import { createVoteRoutes } from "./routes/votes.js"
import { createSearchRoutes } from "./routes/search.js"
import { createOverviewRoutes } from "./routes/overview.js"

export type AppDeps = {
  db?: Db
  auth?: AuthProvider
  storage?: StorageProvider
  /** Reserved for auth email dispatch wired in #153. */
  email?: EmailProvider
}

export function createApp(deps: AppDeps = {}) {
  const resolvedDb = deps.db ?? defaultDb
  const resolvedAuth = deps.auth ?? defaultAuth
  const resolvedStorage = deps.storage ?? createStorage()

  // Compose domain modules
  const academic = createAcademic({ db: resolvedDb })
  const courseMaterials = createCourseMaterials({
    db: resolvedDb,
    storage: resolvedStorage,
  })
  const qa = createQa({ db: resolvedDb })
  const voting = createVoting({ db: resolvedDb })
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

  // Mount Better Auth router
  app.on(["POST", "GET"], "/api/auth/*", (c) => {
    return resolvedAuth.handler(c.req.raw)
  })

  // Mount chained API routes for full RPC type inference
  const routes = app
    .route("/api", createAcademicRoutes({ academic }))
    .route(
      "/api/course-materials",
      createCourseMaterialRoutes({ courseMaterials })
    )
    .route("/api/questions", createQuestionRoutes({ qa }))
    .route("/api/votes", createVoteRoutes({ voting }))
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
  }

  return routes
}

export type AppType = ReturnType<typeof createApp>

export const app = createApp()
export const routes = app

export { requireAuth, optionalAuth }
export default app
