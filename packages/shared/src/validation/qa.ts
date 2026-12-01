import { z } from "zod"
import { QUESTION_SORT_OPTIONS } from "../types/qa"
import { optionalQueryString } from "./common"

export const questionSortSchema = z.enum(QUESTION_SORT_OPTIONS, {
  message: "Invalid sort",
})
export type QuestionSort = z.infer<typeof questionSortSchema>

/**
 * Validated query parameters for listing questions.
 */
export const listQuestionsQuerySchema = z.object({
  courseId: optionalQueryString,
  departmentId: optionalQueryString,
  sort: optionalQueryString.pipe(questionSortSchema.default("newest")),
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
    .max(200, "Title is too long"),
  body: z.string().trim().min(1, "Question body is required"),
})
export type AskQuestionPayload = z.infer<typeof askQuestionSchema>

/**
 * Validated answer submission payload received by the API.
 */
export const postAnswerSchema = z.object({
  body: z.string().trim().min(1, "Answer body cannot be empty"),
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
