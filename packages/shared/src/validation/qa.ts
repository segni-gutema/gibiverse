import { z } from "zod"
import { DEFAULT_QUESTIONS_PAGE_SIZE } from "../types/pagination"
import {
  MAX_QA_BODY_LENGTH,
  MAX_QUESTION_TITLE_LENGTH,
  QUESTION_SORT_OPTIONS,
} from "../types/qa"
import { attachmentsInputSchema } from "./attachment"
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
