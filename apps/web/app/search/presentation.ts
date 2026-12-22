import type { Client, InferResponseType } from "@gibiverse/api-client"
import {
  OFFSET_MAX_PAGE,
  SEARCH_ALL_PREVIEW_LIMIT,
  SEARCH_COUNT_CAP,
  type CourseMaterialSummary,
  type CourseMaterialType,
  type QuestionSummary,
  type SearchCounts,
  type SearchSort,
  type SearchType,
} from "@gibiverse/shared/types"

export type { SearchType, SearchSort, SearchCounts }
export type SearchTab = SearchType

export const ALL_TAB_PREVIEW_LIMIT = SEARCH_ALL_PREVIEW_LIMIT

export type SearchResultCourseMaterial = Omit<
  CourseMaterialSummary,
  "universityName" | "courseMaterialType"
> & {
  courseMaterialType: CourseMaterialType | string
  universityName?: string
}

export type SearchResultQuestion = QuestionSummary & {
  universityId?: string
  universityName?: string
}

export type SearchResultCourse = {
  id: string
  name: string
  code: string
  universityId: string
  universityName: string
  departmentId: string
  departmentName: string
  materialsCount: number
  questionsCount: number
}

export type SearchResponse = InferResponseType<
  Client["api"]["search"]["$get"],
  200
>

export type SearchFilterParams = {
  universityId?: string | null
  departmentId?: string | null
  courseId?: string | null
  courseMaterialType?: CourseMaterialType | null
  unanswered?: boolean | null
  sort?: SearchSort | null
  page?: number | null
}

/**
 * Formats a capped search count, rendering `100+` when the API reports 101+.
 */
export function formatSearchCount(
  count: number,
  cap: number = SEARCH_COUNT_CAP
): string {
  if (count >= cap) {
    return `${cap - 1}+`
  }
  return String(count)
}

/**
 * Parses and clamps an offset `?page=` query param to 1..OFFSET_MAX_PAGE.
 */
export function parseSearchPage(raw?: string | null): number {
  if (!raw) return 1
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed) || parsed < 1) return 1
  return Math.min(OFFSET_MAX_PAGE, parsed)
}

export function emptySearchResponse(type: SearchType = "all"): SearchResponse {
  return {
    query: "",
    type,
    matchMode: "fts",
    counts: { all: 0, courseMaterials: 0, questions: 0, courses: 0 },
    pagination: null,
    courseMaterials: [],
    questions: [],
    courses: [],
  }
}

function appendSearchParams(
  params: URLSearchParams,
  type?: SearchType,
  filters?: SearchFilterParams
) {
  if (type && type !== "all") {
    params.set("type", type)
  }
  if (filters?.universityId) params.set("universityId", filters.universityId)
  if (filters?.departmentId) params.set("departmentId", filters.departmentId)
  if (filters?.courseId) params.set("courseId", filters.courseId)
  if (filters?.courseMaterialType) {
    params.set("courseMaterialType", filters.courseMaterialType)
  }
  if (filters?.unanswered === true) {
    params.set("unanswered", "true")
  }
  if (filters?.sort) {
    params.set("sort", filters.sort)
  }
  if (type && type !== "all" && filters?.page && filters.page >= 1) {
    params.set("page", String(Math.min(OFFSET_MAX_PAGE, filters.page)))
  }
}

export function buildSearchQuery(
  query: string,
  type?: SearchType,
  filters?: SearchFilterParams
): string {
  const trimmed = query.trim()
  if (!trimmed) {
    return "/api/search"
  }

  const params = new URLSearchParams()
  params.set("q", trimmed)
  appendSearchParams(params, type, filters)

  return `/api/search?${params.toString()}`
}

export function buildSearchPageUrl(
  query: string,
  type?: SearchType,
  filters?: SearchFilterParams
): string {
  const trimmed = query.trim()
  const params = new URLSearchParams()

  if (trimmed) {
    params.set("q", trimmed)
  }
  appendSearchParams(params, type, filters)

  const qs = params.toString()
  return qs ? `/search?${qs}` : "/search"
}

export function getSearchEmptyState(
  query: string,
  type: SearchType,
  hasActiveFilters = false
): { title: string; description: string } {
  const trimmed = query.trim()
  if (!trimmed) {
    return {
      title: "Search Gibiverse",
      description:
        "Find course materials, questions, and courses by keyword, title, or course code.",
    }
  }

  if (hasActiveFilters) {
    if (type === "course-materials") {
      return {
        title: "No course materials match these filters",
        description:
          "Try clearing or adjusting the course material type, university, or course filters.",
      }
    }
    if (type === "questions") {
      return {
        title: "No questions match these filters",
        description:
          "Try clearing or adjusting the university, course, or unanswered filters.",
      }
    }
    if (type === "courses") {
      return {
        title: "No courses match these filters",
        description:
          "Try resetting the filters or choosing another university or department.",
      }
    }
  }

  if (type === "course-materials") {
    return {
      title: "No course materials found",
      description: `We couldn't find any course materials matching "${trimmed}". Try checking for typos or searching for a course code.`,
    }
  }

  if (type === "questions") {
    return {
      title: "No questions found",
      description: `We couldn't find any questions matching "${trimmed}". Try checking for typos or searching for a course code.`,
    }
  }

  if (type === "courses") {
    return {
      title: "No courses found",
      description: `We couldn't find any courses matching "${trimmed}". Try searching by course code (e.g. CS101) or title.`,
    }
  }

  return {
    title: "No results found",
    description: `We couldn't find any results matching "${trimmed}". Try checking for typos or searching for a course code.`,
  }
}

/**
 * Computes a compact window of page numbers for offset pagination controls.
 */
export function buildPageWindow(
  currentPage: number,
  totalPages: number,
  maxVisible = 5
): number[] {
  if (totalPages <= 0) return []
  const half = Math.floor(maxVisible / 2)
  let start = Math.max(1, currentPage - half)
  const end = Math.min(totalPages, start + maxVisible - 1)
  if (end - start + 1 < maxVisible) {
    start = Math.max(1, end - maxVisible + 1)
  }
  const pages: number[] = []
  for (let p = start; p <= end; p++) {
    pages.push(p)
  }
  return pages
}
