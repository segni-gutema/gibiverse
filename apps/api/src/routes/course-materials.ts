import { Hono } from "hono"
import { zValidator } from "@hono/zod-validator"
import {
  confirmCourseMaterialUploadSchema,
  courseMaterialUploadIntentSchema,
  listCourseMaterialsQuerySchema,
  updateCourseMaterialSchema,
} from "@gibiverse/shared/validation"
import { statusFor } from "../lib/result.js"
import { validationErrorHandler } from "../lib/validation.js"
import { requireAuth } from "../middleware/auth.js"
import type { createCourseMaterials } from "../modules/course-materials/index.js"

type CourseMaterialsDeps = {
  courseMaterials: ReturnType<typeof createCourseMaterials>
}

export function createCourseMaterialRoutes({
  courseMaterials,
}: CourseMaterialsDeps) {
  return new Hono()
    .get(
      "/",
      zValidator(
        "query",
        listCourseMaterialsQuerySchema,
        validationErrorHandler("Invalid query")
      ),
      async (c) => {
        const {
          courseMaterialType,
          universityId,
          departmentId,
          courseId,
          sort,
          cursor,
          limit,
        } = c.req.valid("query")

        const result = await courseMaterials.list({
          courseMaterialType,
          universityId,
          departmentId,
          courseId,
          sort,
          cursor,
          limit,
        })

        if (!result.ok) {
          return c.json(
            { error: result.error.message },
            statusFor(result.error)
          )
        }

        return c.json(result.data)
      }
    )
    .post(
      "/upload-intent",
      requireAuth,
      zValidator(
        "json",
        courseMaterialUploadIntentSchema,
        validationErrorHandler("Invalid upload intent")
      ),
      async (c) => {
        const user = c.get("user")
        if (!user) {
          return c.json({ error: "Unauthorized" }, 401)
        }

        const input = c.req.valid("json")
        const result = await courseMaterials.createUploadIntent({
          student: { id: user.id, name: user.name },
          title: input.title,
          courseId: input.courseId,
          courseMaterialType: input.courseMaterialType,
          academicPeriod: input.academicPeriod,
          fileName: input.fileName,
          mimeType: input.mimeType,
          fileSize: input.fileSize,
        })

        if (!result.ok) {
          return c.json(
            { error: result.error.message },
            statusFor(result.error)
          )
        }

        return c.json(result.data, 200)
      }
    )
    .get("/:id/preview-url", async (c) => {
      const id = c.req.param("id")
      const result = await courseMaterials.getPreviewUrl(id)

      if (!result.ok) {
        return c.json({ error: result.error.message }, statusFor(result.error))
      }

      return c.json(result.data, 200)
    })
    .get("/:id/download", async (c) => {
      const id = c.req.param("id")
      const result = await courseMaterials.getDownloadUrl(id)

      if (!result.ok) {
        return c.json({ error: result.error.message }, statusFor(result.error))
      }

      return c.redirect(result.data.url, 302)
    })
    .get("/:id", async (c) => {
      const id = c.req.param("id")
      const result = await courseMaterials.get(id)

      if (!result.ok) {
        return c.json({ error: result.error.message }, statusFor(result.error))
      }

      return c.json(result.data)
    })
    .post(
      "/",
      requireAuth,
      zValidator(
        "json",
        confirmCourseMaterialUploadSchema,
        validationErrorHandler("Invalid upload confirmation")
      ),
      async (c) => {
        const user = c.get("user")
        if (!user) {
          return c.json({ error: "Unauthorized" }, 401)
        }

        const input = c.req.valid("json")
        const result = await courseMaterials.confirmUpload({
          student: { id: user.id, name: user.name },
          uploadToken: input.uploadToken,
          title: input.title,
          courseId: input.courseId,
          courseMaterialType: input.courseMaterialType,
          academicPeriod: input.academicPeriod,
        })

        if (!result.ok) {
          return c.json(
            { error: result.error.message },
            statusFor(result.error)
          )
        }

        return c.json(result.data, 201)
      }
    )
    .patch(
      "/:id",
      requireAuth,
      zValidator(
        "json",
        updateCourseMaterialSchema,
        validationErrorHandler("Invalid course material update")
      ),
      async (c) => {
        const user = c.get("user")
        if (!user) {
          return c.json({ error: "Unauthorized" }, 401)
        }

        const input = c.req.valid("json")
        const result = await courseMaterials.update({
          student: { id: user.id, name: user.name },
          courseMaterialId: c.req.param("id"),
          ...input,
        })

        if (!result.ok) {
          return c.json(
            { error: result.error.message },
            statusFor(result.error)
          )
        }

        return c.json(result.data, 200)
      }
    )
    .delete("/:id", requireAuth, async (c) => {
      const user = c.get("user")
      if (!user) {
        return c.json({ error: "Unauthorized" }, 401)
      }

      const result = await courseMaterials.remove({
        student: { id: user.id, name: user.name },
        courseMaterialId: c.req.param("id"),
      })

      if (!result.ok) {
        return c.json({ error: result.error.message }, statusFor(result.error))
      }

      return c.body(null, 204)
    })
}
