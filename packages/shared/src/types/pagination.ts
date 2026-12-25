export const CATALOG_SORT_OPTIONS = ["newest", "oldest"] as const
export type CatalogSort = (typeof CATALOG_SORT_OPTIONS)[number]

export const DEFAULT_COURSE_MATERIALS_PAGE_SIZE = 18
export const DEFAULT_QUESTIONS_PAGE_SIZE = 20

/**
 * Envelope returned by keyset-paginated catalog endpoints (ADR 0011).
 */
export type KeysetPage<T> = {
  items: T[]
  nextCursor: string | null
  hasMore: boolean
}

/**
 * Envelope returned by bounded offset-paginated catalog endpoints (ADR 0011).
 */
export type OffsetPage<T> = {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  hasMore: boolean
}
