import { z } from "zod"
import { SEARCH_TYPES, COURSE_SORT_OPTIONS } from "../types/search"
import { optionalQueryString } from "./common"
import { courseMaterialTypeSchema } from "./course-material"
import { questionSortSchema } from "./qa"

/**
 * Schema validating the search type parameter.
 */
export const searchTypeSchema = z.enum(SEARCH_TYPES, {
  message: "Invalid search type",
})

export type SearchType = z.infer<typeof searchTypeSchema>

export const courseSortSchema = z.enum(COURSE_SORT_OPTIONS)

export const searchSortSchema = z.union([questionSortSchema, courseSortSchema])

export type SearchSort = z.infer<typeof searchSortSchema>

/**
 * Schema validating search query parameters at the route boundary.
 */
export const searchQuerySchema = z.object({
  q: z
    .string()
    .optional()
    .transform((val) => val?.trim() ?? "")
    .default(""),
  type: optionalQueryString.pipe(searchTypeSchema.default("all")),
  universityId: optionalQueryString,
  departmentId: optionalQueryString,
  courseId: optionalQueryString,
  courseMaterialType: courseMaterialTypeSchema.optional(),
  sort: searchSortSchema.optional(),
})

export type SearchQuery = z.infer<typeof searchQuerySchema>
