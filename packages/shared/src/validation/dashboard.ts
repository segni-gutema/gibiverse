import { z } from "zod"
import {
  DASHBOARD_ANSWER_SORT_OPTIONS,
  DASHBOARD_ANSWER_STATUS_OPTIONS,
  DASHBOARD_MATERIAL_SORT_OPTIONS,
  DASHBOARD_PAGE_SIZE,
  DASHBOARD_QUESTION_SORT_OPTIONS,
  DASHBOARD_QUESTION_STATUS_OPTIONS,
} from "../types/dashboard"
import {
  MAX_PAGE_SIZE,
  OFFSET_MAX_PAGE,
  SEARCH_QUERY_MAX_LENGTH,
} from "../types/search"
import { optionalQueryString } from "./common"
import { courseMaterialTypeSchema } from "./course-material"

const dashboardSearchQuery = z
  .string()
  .trim()
  .max(
    SEARCH_QUERY_MAX_LENGTH,
    `Search query must be at most ${SEARCH_QUERY_MAX_LENGTH} characters`
  )
  .optional()
  .transform((val) => val ?? "")
  .default("")

const dashboardPageParam = z.preprocess(
  (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
  z.coerce
    .number()
    .int("Page must be an integer")
    .min(1, "Page must be at least 1")
    .max(OFFSET_MAX_PAGE, `Page cannot exceed ${OFFSET_MAX_PAGE}`)
    .default(1)
)

const dashboardPageSizeParam = z.preprocess(
  (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
  z.coerce
    .number()
    .int("Page size must be an integer")
    .min(1, "Page size must be at least 1")
    .max(MAX_PAGE_SIZE, `Page size cannot exceed ${MAX_PAGE_SIZE}`)
    .default(DASHBOARD_PAGE_SIZE)
)

export const dashboardMaterialsQuerySchema = z.object({
  q: dashboardSearchQuery,
  course: optionalQueryString,
  type: optionalQueryString.pipe(courseMaterialTypeSchema.optional()),
  sort: optionalQueryString.pipe(
    z
      .enum(DASHBOARD_MATERIAL_SORT_OPTIONS, {
        message: "Invalid sort",
      })
      .default("newest")
  ),
  page: dashboardPageParam,
  pageSize: dashboardPageSizeParam,
})

export type DashboardMaterialsQuery = z.infer<
  typeof dashboardMaterialsQuerySchema
>

export const dashboardQuestionsQuerySchema = z.object({
  q: dashboardSearchQuery,
  course: optionalQueryString,
  status: optionalQueryString.pipe(
    z
      .enum(DASHBOARD_QUESTION_STATUS_OPTIONS, {
        message: "Invalid status filter",
      })
      .default("all")
  ),
  sort: optionalQueryString.pipe(
    z
      .enum(DASHBOARD_QUESTION_SORT_OPTIONS, {
        message: "Invalid sort",
      })
      .default("newest")
  ),
  page: dashboardPageParam,
  pageSize: dashboardPageSizeParam,
})

export type DashboardQuestionsQuery = z.infer<
  typeof dashboardQuestionsQuerySchema
>

export const dashboardAnswersQuerySchema = z.object({
  q: dashboardSearchQuery,
  course: optionalQueryString,
  status: optionalQueryString.pipe(
    z
      .enum(DASHBOARD_ANSWER_STATUS_OPTIONS, {
        message: "Invalid status filter",
      })
      .default("all")
  ),
  sort: optionalQueryString.pipe(
    z
      .enum(DASHBOARD_ANSWER_SORT_OPTIONS, {
        message: "Invalid sort",
      })
      .default("newest")
  ),
  page: dashboardPageParam,
  pageSize: dashboardPageSizeParam,
})

export type DashboardAnswersQuery = z.infer<typeof dashboardAnswersQuerySchema>
