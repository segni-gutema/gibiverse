import { CATALOG_SORT_OPTIONS } from "./pagination"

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
  studentId: string
  studentName: string
  answerCount: number
}

/**
 * Question sorting options supported by Gibiverse (ADR 0011).
 */
export const QUESTION_SORT_OPTIONS = CATALOG_SORT_OPTIONS
