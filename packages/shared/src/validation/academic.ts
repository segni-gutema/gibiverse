import { z } from "zod"
import {
  MAX_PAGE_SIZE,
  OFFSET_MAX_PAGE,
  SEARCH_QUERY_MAX_LENGTH,
} from "../types/search"
import { optionalQueryString } from "./common"
import { courseSortSchema } from "./search"

export const departmentQuerySchema = z.object({
  universityId: optionalQueryString,
})

export type DepartmentQuery = z.infer<typeof departmentQuerySchema>

export const courseQuerySchema = z.object({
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
  universityId: optionalQueryString,
  departmentId: optionalQueryString,
  sort: optionalQueryString.pipe(courseSortSchema.optional()),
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

export type CourseQuery = z.infer<typeof courseQuerySchema>
