/**
 * Supported search domains across Gibiverse.
 */
export const SEARCH_TYPES = [
  "all",
  "course-materials",
  "questions",
  "courses",
] as const

/**
 * Course directory sorting options supported across courses and search.
 */
export const COURSE_SORT_OPTIONS = [
  "relevance",
  "code-asc",
  "materials-desc",
  "qa-desc",
] as const

/**
 * Unified kebab-case sorting options supported across /api/search.
 */
export const SEARCH_SORT_OPTIONS = [
  "relevance",
  "newest",
  "oldest",
  "code-asc",
  "materials-desc",
  "qa-desc",
] as const

/**
 * Indicates whether search results came from FTS/prefix matching or trigram fallback.
 */
export const SEARCH_MATCH_MODES = ["fts", "fuzzy"] as const
export type SearchMatchMode = (typeof SEARCH_MATCH_MODES)[number]

/**
 * Shared search and bounded-offset pagination constants (ADR 0011).
 */
export const SEARCH_QUERY_MAX_LENGTH = 200
export const SEARCH_ALL_PREVIEW_LIMIT = 6
export const SEARCH_COUNT_CAP = 101
export const SEARCH_TRIGRAM_MIN_LENGTH = 3
export const SEARCH_TRIGRAM_THRESHOLD = 0.35
export const OFFSET_MAX_PAGE = 100
export const MAX_PAGE_SIZE = 50
export const DEFAULT_SEARCH_MATERIALS_PAGE_SIZE = 18
export const DEFAULT_SEARCH_QUESTIONS_PAGE_SIZE = 20
export const DEFAULT_SEARCH_COURSES_PAGE_SIZE = 18

export type SearchCounts = {
  all: number
  courseMaterials: number
  questions: number
  courses: number
}

export type OffsetPagination = {
  page: number
  pageSize: number
  total: number
  totalPages: number
  hasMore: boolean
  isTotalCapped: boolean
}
