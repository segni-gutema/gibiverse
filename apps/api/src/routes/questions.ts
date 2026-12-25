import { Hono } from "hono"
import { zValidator } from "@hono/zod-validator"
import {
  listQuestionsQuerySchema,
  askQuestionSchema,
  postAnswerSchema,
  acceptAnswerSchema,
  updateQuestionSchema,
  updateAnswerSchema,
  attachmentUploadIntentSchema,
} from "@gibiverse/shared/validation"
import { statusFor } from "../lib/result.js"
import { validationErrorHandler } from "../lib/validation.js"
import { requireAuth } from "../middleware/auth.js"
import type { createQa } from "../modules/qa/index.js"

type QaDeps = { qa: ReturnType<typeof createQa> }

export function createQuestionRoutes({ qa }: QaDeps) {
  return new Hono()
    .get(
      "/",
      zValidator(
        "query",
        listQuestionsQuerySchema,
        validationErrorHandler("Invalid query parameters")
      ),
      async (c) => {
        const filters = c.req.valid("query")

        const result = await qa.list({ filters })

        if (!result.ok) {
          return c.json(
            { error: result.error.message },
            statusFor(result.error)
          )
        }

        return c.json(result.data)
      }
    )
    .get("/:id", async (c) => {
      const questionId = c.req.param("id")

      const result = await qa.get({ questionId })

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
        askQuestionSchema,
        validationErrorHandler("Invalid question input")
      ),
      async (c) => {
        const user = c.get("user")
        if (!user) {
          return c.json({ error: "Unauthorized" }, 401)
        }

        const payload = c.req.valid("json")

        const result = await qa.ask({
          student: { id: user.id, name: user.name },
          ...payload,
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
    .post(
      "/attachments/upload-intent",
      requireAuth,
      zValidator(
        "json",
        attachmentUploadIntentSchema,
        validationErrorHandler("Invalid Attachment upload intent")
      ),
      async (c) => {
        const user = c.get("user")
        if (!user) {
          return c.json({ error: "Unauthorized" }, 401)
        }

        const payload = c.req.valid("json")
        const result = await qa.createAttachmentUploadIntent({
          student: { id: user.id, name: user.name },
          ...payload,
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
    .post(
      "/:id/answers",
      requireAuth,
      zValidator(
        "json",
        postAnswerSchema,
        validationErrorHandler("Invalid answer input")
      ),
      async (c) => {
        const user = c.get("user")
        if (!user) {
          return c.json({ error: "Unauthorized" }, 401)
        }

        const questionId = c.req.param("id")
        const { body, attachments } = c.req.valid("json")

        const result = await qa.answer({
          student: { id: user.id, name: user.name },
          questionId,
          body,
          attachments,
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
    .post(
      "/:id/accept",
      requireAuth,
      zValidator(
        "json",
        acceptAnswerSchema,
        validationErrorHandler("Invalid accepted answer payload")
      ),
      async (c) => {
        const user = c.get("user")
        if (!user) {
          return c.json({ error: "Unauthorized" }, 401)
        }

        const questionId = c.req.param("id")
        const { answerId } = c.req.valid("json")

        const result = await qa.accept({
          student: { id: user.id, name: user.name },
          questionId,
          answerId,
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
    .patch(
      "/:id",
      requireAuth,
      zValidator(
        "json",
        updateQuestionSchema,
        validationErrorHandler("Invalid question update")
      ),
      async (c) => {
        const user = c.get("user")
        if (!user) {
          return c.json({ error: "Unauthorized" }, 401)
        }

        const questionId = c.req.param("id")
        const payload = c.req.valid("json")

        const result = await qa.updateQuestion({
          student: { id: user.id, name: user.name },
          questionId,
          ...payload,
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

      const result = await qa.deleteQuestion({
        student: { id: user.id, name: user.name },
        questionId: c.req.param("id"),
      })

      if (!result.ok) {
        return c.json({ error: result.error.message }, statusFor(result.error))
      }

      return c.body(null, 204)
    })
    .patch(
      "/:id/answers/:answerId",
      requireAuth,
      zValidator(
        "json",
        updateAnswerSchema,
        validationErrorHandler("Invalid answer update")
      ),
      async (c) => {
        const user = c.get("user")
        if (!user) {
          return c.json({ error: "Unauthorized" }, 401)
        }

        const questionId = c.req.param("id")
        const answerId = c.req.param("answerId")
        const payload = c.req.valid("json")

        const result = await qa.updateAnswer({
          student: { id: user.id, name: user.name },
          questionId,
          answerId,
          ...payload,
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
    .delete("/:id/answers/:answerId", requireAuth, async (c) => {
      const user = c.get("user")
      if (!user) {
        return c.json({ error: "Unauthorized" }, 401)
      }

      const result = await qa.deleteAnswer({
        student: { id: user.id, name: user.name },
        questionId: c.req.param("id"),
        answerId: c.req.param("answerId"),
      })

      if (!result.ok) {
        return c.json({ error: result.error.message }, statusFor(result.error))
      }

      return c.body(null, 204)
    })
}
