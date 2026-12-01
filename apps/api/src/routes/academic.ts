import { Hono } from "hono"
import { zValidator } from "@hono/zod-validator"
import {
  courseQuerySchema,
  departmentQuerySchema,
} from "@gibiverse/shared/validation"
import { statusFor } from "../lib/result.js"
import { validationErrorHandler } from "../lib/validation.js"
import type { createAcademic } from "../modules/academic/index.js"

type AcademicDeps = { academic: ReturnType<typeof createAcademic> }

export function createAcademicRoutes({ academic }: AcademicDeps) {
  return new Hono()
    .get("/universities", async (c) => {
      const result = await academic.listUniversities()
      if (!result.ok) {
        return c.json({ error: result.error.message }, statusFor(result.error))
      }
      return c.json(result.data)
    })
    .get(
      "/departments",
      zValidator(
        "query",
        departmentQuerySchema,
        validationErrorHandler("Invalid query parameters")
      ),
      async (c) => {
        const { universityId } = c.req.valid("query")
        const result = await academic.listDepartments(universityId)
        if (!result.ok) {
          return c.json(
            { error: result.error.message },
            statusFor(result.error)
          )
        }
        return c.json(result.data)
      }
    )
    .get(
      "/courses",
      zValidator(
        "query",
        courseQuerySchema,
        validationErrorHandler("Invalid query parameters")
      ),
      async (c) => {
        const query = c.req.valid("query")
        const result = await academic.listCourses(query)
        if (!result.ok) {
          return c.json(
            { error: result.error.message },
            statusFor(result.error)
          )
        }
        return c.json(result.data)
      }
    )
    .get("/courses/:id", async (c) => {
      const id = c.req.param("id")
      const result = await academic.getCourseDetails(id)
      if (!result.ok) {
        return c.json({ error: result.error.message }, statusFor(result.error))
      }
      return c.json(result.data)
    })
}
