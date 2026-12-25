import { z } from "zod"
import { DEFAULT_QUESTIONS_PAGE_SIZE } from "../types/pagination"
import {
  MAX_QA_BODY_LENGTH,
  MAX_QUESTION_TITLE_LENGTH,
  QUESTION_SORT_OPTIONS,
} from "../types/qa"
import { attachmentsInputSchema } from "./attachment"
import {
  MAX_ATTACHMENT_ALT_TEXT_LENGTH,
  MAX_ATTACHMENTS_PER_TARGET,
} from "../types/attachment"
import {
  optionalBooleanQueryParam,
  optionalLimitQueryParam,
  optionalQueryString,
} from "./common"

export const questionSortSchema = z.enum(QUESTION_SORT_OPTIONS, {
  message: "Invalid sort",
})
export type QuestionSort = z.infer<typeof questionSortSchema>

/**
 * Validated query parameters for listing questions.
 */
export const listQuestionsQuerySchema = z.object({
  universityId: optionalQueryString,
  departmentId: optionalQueryString,
  courseId: optionalQueryString,
  sort: optionalQueryString.pipe(questionSortSchema.default("newest")),
  unanswered: optionalBooleanQueryParam,
  cursor: optionalQueryString,
  limit: optionalLimitQueryParam(DEFAULT_QUESTIONS_PAGE_SIZE),
})
export type ListQuestionsQuery = z.infer<typeof listQuestionsQuerySchema>

/**
 * Validated question creation payload received by the API.
 */
export const askQuestionSchema = z.object({
  courseId: z.string().trim().min(1, "Course is required"),
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(
      MAX_QUESTION_TITLE_LENGTH,
      `Title must be at most ${MAX_QUESTION_TITLE_LENGTH} characters`
    ),
  body: z
    .string()
    .trim()
    .min(1, "Question body is required")
    .max(
      MAX_QA_BODY_LENGTH,
      `Question body must be at most ${MAX_QA_BODY_LENGTH} characters`
    ),
  attachments: attachmentsInputSchema.optional(),
})
export type AskQuestionPayload = z.infer<typeof askQuestionSchema>

/**
 * Validated answer submission payload received by the API.
 */
export const postAnswerSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Answer body cannot be empty")
    .max(
      MAX_QA_BODY_LENGTH,
      `Answer body must be at most ${MAX_QA_BODY_LENGTH} characters`
    ),
  attachments: attachmentsInputSchema.optional(),
})
export type PostAnswerPayload = z.infer<typeof postAnswerSchema>

/**
 * Validated accept answer payload received by the API.
 */
export const acceptAnswerSchema = z.object({
  answerId: z
    .string()
    .trim()
    .min(1, "Answer ID must be valid")
    .nullable()
    .optional()
    .default(null),
})
export type AcceptAnswerPayload = z.infer<typeof acceptAnswerSchema>

const attachmentIdSchema = z.string().trim().min(1, "Attachment ID is required")

export const attachmentUpdateSchema = z.object({
  id: attachmentIdSchema,
  altText: z
    .string()
    .trim()
    .max(
      MAX_ATTACHMENT_ALT_TEXT_LENGTH,
      `Alt text must be at most ${MAX_ATTACHMENT_ALT_TEXT_LENGTH} characters`
    )
    .nullable(),
})
export type AttachmentUpdate = z.infer<typeof attachmentUpdateSchema>

const attachmentRemoveIdsSchema = z
  .array(attachmentIdSchema)
  .max(
    MAX_ATTACHMENTS_PER_TARGET,
    `At most ${MAX_ATTACHMENTS_PER_TARGET} Attachments can be removed at once`
  )
  .refine(
    (ids) => new Set(ids).size === ids.length,
    "Attachment IDs to remove must be unique"
  )

const attachmentUpdatesSchema = z
  .array(attachmentUpdateSchema)
  .max(
    MAX_ATTACHMENTS_PER_TARGET,
    `At most ${MAX_ATTACHMENTS_PER_TARGET} Attachments can be updated at once`
  )
  .refine(
    (updates) =>
      new Set(updates.map((update) => update.id)).size === updates.length,
    "Updated Attachment IDs must be unique"
  )

const attachmentEditFields = {
  newAttachments: attachmentsInputSchema.optional(),
  removeAttachmentIds: attachmentRemoveIdsSchema.optional(),
  updatedAttachments: attachmentUpdatesSchema.optional(),
}

function hasAttachmentEdits(data: {
  newAttachments?: unknown[]
  removeAttachmentIds?: unknown[]
  updatedAttachments?: unknown[]
}): boolean {
  return (
    (data.newAttachments?.length ?? 0) > 0 ||
    (data.removeAttachmentIds?.length ?? 0) > 0 ||
    (data.updatedAttachments?.length ?? 0) > 0
  )
}

/**
 * Validated partial question edit payload. At least one editable field is
 * required; Attachment changes are applied atomically with the question edit.
 */
export const updateQuestionSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title is required")
      .max(
        MAX_QUESTION_TITLE_LENGTH,
        `Title must be at most ${MAX_QUESTION_TITLE_LENGTH} characters`
      )
      .optional(),
    body: z
      .string()
      .trim()
      .min(1, "Question body is required")
      .max(
        MAX_QA_BODY_LENGTH,
        `Question body must be at most ${MAX_QA_BODY_LENGTH} characters`
      )
      .optional(),
    courseId: z.string().trim().min(1, "Course is required").optional(),
    ...attachmentEditFields,
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.body !== undefined ||
      data.courseId !== undefined ||
      hasAttachmentEdits(data),
    {
      message: "At least one editable field is required",
    }
  )
export type UpdateQuestionPayload = z.infer<typeof updateQuestionSchema>

/**
 * Validated partial answer edit payload. At least one editable field is
 * required; Attachment changes are applied atomically with the answer edit.
 */
export const updateAnswerSchema = z
  .object({
    body: z
      .string()
      .trim()
      .min(1, "Answer body cannot be empty")
      .max(
        MAX_QA_BODY_LENGTH,
        `Answer body must be at most ${MAX_QA_BODY_LENGTH} characters`
      )
      .optional(),
    ...attachmentEditFields,
  })
  .refine((data) => data.body !== undefined || hasAttachmentEdits(data), {
    message: "At least one editable field is required",
  })
export type UpdateAnswerPayload = z.infer<typeof updateAnswerSchema>
