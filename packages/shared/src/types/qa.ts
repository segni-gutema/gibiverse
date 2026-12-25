import { CATALOG_SORT_OPTIONS } from "./pagination"

export const MAX_QUESTION_TITLE_LENGTH = 200
export const MAX_QA_BODY_LENGTH = 20_000

/**
 * Summary view of a question as returned by the API list endpoint.
 * Contains only the fields needed for catalog/list rendering.
 */
export type QuestionSummary = {
  id: string
  title: string
  body: string
  createdAt: string | Date
  courseId: string
  courseCode: string
  courseName: string
  studentId: string | null
  studentName: string
  answerCount: number
  attachmentCount: number
}

/**
 * Question sorting options supported by Gibiverse (ADR 0011).
 */
export const QUESTION_SORT_OPTIONS = CATALOG_SORT_OPTIONS
