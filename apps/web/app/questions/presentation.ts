import type { Client, InferResponseType } from "@gibiverse/api-client"
import {
  QUESTION_SORT_OPTIONS,
  postAnswerSchema,
  type QuestionSort,
  type QuestionSummary,
} from "@gibiverse/shared/types"

export type { QuestionSort }

export type QuestionCatalogFilters = {
  courseId: string | null
  universityId: string | null
  departmentId?: string | null
  sort: QuestionSort
  unanswered?: boolean
}

export type CatalogQuestion = QuestionSummary

export type QuestionCatalogEmptyState = {
  title: string
  description: string
}

export function hasActiveQuestionFilters(
  filters: QuestionCatalogFilters
): boolean {
  return Boolean(
    filters.courseId ||
    filters.universityId ||
    filters.departmentId ||
    filters.unanswered
  )
}

export function isDefaultQuestionFilters(
  filters: QuestionCatalogFilters
): boolean {
  return !hasActiveQuestionFilters(filters) && filters.sort === "newest"
}

function firstParam(value: string | string[] | undefined): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
  }
  if (Array.isArray(value) && typeof value[0] === "string") {
    const trimmed = value[0].trim()
    return trimmed.length > 0 ? trimmed : null
  }
  return null
}

export function parseQuestionSearchParams(
  searchParams: Record<string, string | string[] | undefined>
): QuestionCatalogFilters {
  const rawSort = firstParam(searchParams.sort)
  const sort = QUESTION_SORT_OPTIONS.find((s) => s === rawSort) ?? "newest"
  const rawUnanswered = firstParam(searchParams.unanswered)?.toLowerCase()
  const unanswered = rawUnanswered === "true" || rawUnanswered === "1"
  return {
    universityId: firstParam(searchParams.universityId),
    departmentId: firstParam(searchParams.departmentId),
    courseId: firstParam(searchParams.courseId),
    sort,
    unanswered,
  }
}

export function questionFiltersToSearchParams(
  filters: QuestionCatalogFilters
): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.universityId) params.set("universityId", filters.universityId)
  if (filters.departmentId) params.set("departmentId", filters.departmentId)
  if (filters.courseId) params.set("courseId", filters.courseId)
  if (filters.unanswered) params.set("unanswered", "true")
  if (filters.sort && filters.sort !== "newest") {
    params.set("sort", filters.sort)
  }
  return params
}

export function questionCatalogEmptyState(
  filters: QuestionCatalogFilters
): QuestionCatalogEmptyState {
  if (hasActiveQuestionFilters(filters)) {
    return {
      title: "No questions match these filters",
      description:
        "Try clearing or adjusting the university or course filters.",
    }
  }

  return {
    title: "No questions yet",
    description: "Be the first to ask an academic question for your courses.",
  }
}

export function buildQuestionsQuery(filters: QuestionCatalogFilters): string {
  const params = questionFiltersToSearchParams(filters)
  const qs = params.toString()
  return qs ? `/api/questions?${qs}` : "/api/questions"
}

export type QuestionDetail = InferResponseType<
  Client["api"]["questions"][":id"]["$get"],
  200
>

export type AnswerItem = QuestionDetail["answers"][number]

export function canAcceptAnswer(
  questionStudentId?: string | null,
  currentStudentId?: string | null
): boolean {
  if (!questionStudentId || !currentStudentId) {
    return false
  }
  return questionStudentId === currentStudentId
}

export function isAnswerAccepted(
  answerId: string | null | undefined,
  acceptedAnswerId: string | null | undefined
): boolean {
  if (!acceptedAnswerId || !answerId) {
    return false
  }
  return acceptedAnswerId === answerId
}

export function validateAnswerSubmission(body: string): {
  valid: boolean
  error?: string
  body?: string
} {
  const result = postAnswerSchema.safeParse({ body })
  if (!result.success) {
    return {
      valid: false,
      error: result.error.issues[0]?.message ?? "Answer body cannot be empty",
    }
  }
  return {
    valid: true,
    body: result.data.body,
  }
}

export const ASK_QUESTION_PATH = "/questions/ask"

export function getAskSignInHref(
  callbackPath: string = ASK_QUESTION_PATH
): string {
  const callbackUrl = encodeURIComponent(callbackPath)
  return `/sign-in?callbackUrl=${callbackUrl}`
}

export function buildAskQuestionHref(options?: {
  initialCourseId?: string
  initialUniversityId?: string
}): string {
  const params = new URLSearchParams()
  if (options?.initialCourseId) params.set("courseId", options.initialCourseId)
  if (options?.initialUniversityId) {
    params.set("universityId", options.initialUniversityId)
  }
  const qs = params.toString()
  return qs ? `${ASK_QUESTION_PATH}?${qs}` : ASK_QUESTION_PATH
}

export function formatDetailDate(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}
