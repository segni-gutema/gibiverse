import { z } from "zod"
import {
  SEARCH_TYPES,
  COURSE_SORT_OPTIONS,
  SEARCH_SORT_OPTIONS,
  SEARCH_QUERY_MAX_LENGTH,
  OFFSET_MAX_PAGE,
  MAX_PAGE_SIZE,
} from "../types/search"
import { optionalBooleanQueryParam, optionalQueryString } from "./common"
import { courseMaterialTypeSchema } from "./course-material"

/**
 * Schema validating the search type parameter.
 */
export const searchTypeSchema = z.enum(SEARCH_TYPES, {
  message: "Invalid search type",
})

export type SearchType = z.infer<typeof searchTypeSchema>

export const courseSortSchema = z.enum(COURSE_SORT_OPTIONS, {
  message: "Invalid sort",
})

export const searchSortSchema = z.enum(SEARCH_SORT_OPTIONS, {
  message: "Invalid sort",
})

export type SearchSort = z.infer<typeof searchSortSchema>

/**
 * Schema validating search query parameters at the route boundary.
 */
export const searchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(
      SEARCH_QUERY_MAX_LENGTH,
      `Search query must be at most ${SEARCH_QUERY_MAX_LENGTH} characters`
    )
    .optional()
    .transform((val) => val ?? "")
    .default(""),
  type: optionalQueryString.pipe(searchTypeSchema.default("all")),
  universityId: optionalQueryString,
  departmentId: optionalQueryString,
  courseId: optionalQueryString,
  courseMaterialType: optionalQueryString.pipe(
    courseMaterialTypeSchema.optional()
  ),
  unanswered: optionalBooleanQueryParam,
  sort: optionalQueryString.pipe(searchSortSchema.optional()),
  page: z.coerce
    .number()
    .int("Page must be an integer")
    .min(1, "Page must be at least 1")
    .max(OFFSET_MAX_PAGE, `Page cannot exceed ${OFFSET_MAX_PAGE}`)
    .default(1),
  pageSize: z.coerce
    .number()
    .int("Page size must be an integer")
    .min(1, "Page size must be at least 1")
    .max(MAX_PAGE_SIZE, `Page size cannot exceed ${MAX_PAGE_SIZE}`)
    .optional(),
})

export type SearchQuery = z.infer<typeof searchQuerySchema>
