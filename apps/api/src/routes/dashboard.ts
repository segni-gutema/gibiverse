import { Hono } from "hono"
import { zValidator } from "@hono/zod-validator"
import {
  dashboardAnswersQuerySchema,
  dashboardMaterialsQuerySchema,
  dashboardQuestionsQuerySchema,
} from "@gibiverse/shared/validation"
import { validationErrorHandler } from "../lib/validation.js"
import { requireAuth } from "../middleware/auth.js"
import type { createDashboard } from "../modules/dashboard/index.js"

type DashboardDeps = {
  dashboard: ReturnType<typeof createDashboard>
}

export function createDashboardRoutes({ dashboard }: DashboardDeps) {
  return new Hono()
    .get("/counts", requireAuth, async (c) => {
      const user = c.get("user")
      if (!user) {
        return c.json({ error: "Unauthorized" }, 401)
      }

      const counts = await dashboard.getCounts(user.id)
      return c.json(counts)
    })
    .get(
      "/course-materials",
      requireAuth,
      zValidator(
        "query",
        dashboardMaterialsQuerySchema,
        validationErrorHandler("Invalid query parameters")
      ),
      async (c) => {
        const user = c.get("user")
        if (!user) {
          return c.json({ error: "Unauthorized" }, 401)
        }

        const query = c.req.valid("query")
        const data = await dashboard.listCourseMaterials({
          student: { id: user.id, name: user.name },
          query,
        })
        return c.json(data)
      }
    )
    .get(
      "/questions",
      requireAuth,
      zValidator(
        "query",
        dashboardQuestionsQuerySchema,
        validationErrorHandler("Invalid query parameters")
      ),
      async (c) => {
        const user = c.get("user")
        if (!user) {
          return c.json({ error: "Unauthorized" }, 401)
        }

        const query = c.req.valid("query")
        const data = await dashboard.listQuestions({
          student: { id: user.id, name: user.name },
          query,
        })
        return c.json(data)
      }
    )
    .get(
      "/answers",
      requireAuth,
      zValidator(
        "query",
        dashboardAnswersQuerySchema,
        validationErrorHandler("Invalid query parameters")
      ),
      async (c) => {
        const user = c.get("user")
        if (!user) {
          return c.json({ error: "Unauthorized" }, 401)
        }

        const query = c.req.valid("query")
        const data = await dashboard.listAnswers({
          student: { id: user.id, name: user.name },
          query,
        })
        return c.json(data)
      }
    )
}
