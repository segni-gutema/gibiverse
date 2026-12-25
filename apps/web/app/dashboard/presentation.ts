import {
  COURSE_MATERIAL_TYPES,
  DASHBOARD_ANSWER_SORT_OPTIONS,
  DASHBOARD_ANSWER_STATUS_OPTIONS,
  DASHBOARD_MATERIAL_SORT_OPTIONS,
  DASHBOARD_PAGE_SIZE,
  DASHBOARD_QUESTION_SORT_OPTIONS,
  DASHBOARD_QUESTION_STATUS_OPTIONS,
  DASHBOARD_TABS,
  OFFSET_MAX_PAGE,
  type CourseMaterialType,
  type DashboardAnswerItem,
  type DashboardAnswerSort,
  type DashboardAnswerStatus,
  type DashboardCounts,
  type DashboardCourseMaterialItem,
  type DashboardListResponse,
  type DashboardMaterialSort,
  type DashboardQuestionItem,
  type DashboardQuestionSort,
  type DashboardQuestionStatus,
  type DashboardTab,
} from "@gibiverse/shared/types"

export type DashboardMaterialsFilters = {
  q: string
  course: string
  type: CourseMaterialType | "all"
  sort: DashboardMaterialSort
  page: number
}

export type DashboardQuestionsFilters = {
  q: string
  course: string
  status: DashboardQuestionStatus
  sort: DashboardQuestionSort
  page: number
}

export type DashboardAnswersFilters = {
  q: string
  course: string
  status: DashboardAnswerStatus
  sort: DashboardAnswerSort
  page: number
}

export type DashboardFiltersByTab = {
  materials: DashboardMaterialsFilters
  questions: DashboardQuestionsFilters
  answers: DashboardAnswersFilters
}

export type DashboardInitialData =
  | {
      tab: "materials"
      data: DashboardListResponse<DashboardCourseMaterialItem>
    }
  | {
      tab: "questions"
      data: DashboardListResponse<DashboardQuestionItem>
    }
  | {
      tab: "answers"
      data: DashboardListResponse<DashboardAnswerItem>
    }

export const EMPTY_DASHBOARD_COUNTS: DashboardCounts = {
  materials: 0,
  questions: 0,
  answers: 0,
}

export function emptyDashboardList<T>(
  page = 1,
  counts: DashboardCounts = EMPTY_DASHBOARD_COUNTS
): DashboardListResponse<T> {
  return {
    items: [],
    page,
    pageSize: DASHBOARD_PAGE_SIZE,
    total: 0,
    totalPages: 1,
    hasMore: false,
    counts,
    courses: [],
  }
}

function firstParam(
  params: Record<string, string | string[] | undefined>,
  key: string
): string | null {
  const raw = params[key]
  if (typeof raw === "string") {
    const trimmed = raw.trim()
    return trimmed.length > 0 ? trimmed : null
  }
  if (Array.isArray(raw) && typeof raw[0] === "string") {
    const trimmed = raw[0].trim()
    return trimmed.length > 0 ? trimmed : null
  }
  return null
}

function parsePage(raw: string | null): number {
  if (!raw) return 1
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed) || parsed < 1) return 1
  return Math.min(OFFSET_MAX_PAGE, parsed)
}

export function parseDashboardTab(
  raw: string | string[] | undefined
): DashboardTab {
  const value =
    typeof raw === "string"
      ? raw.trim().toLowerCase()
      : Array.isArray(raw) && typeof raw[0] === "string"
        ? raw[0].trim().toLowerCase()
        : ""
  return DASHBOARD_TABS.find((tab) => tab === value) ?? "materials"
}

export function parseDashboardMaterialsParams(
  params: Record<string, string | string[] | undefined>
): DashboardMaterialsFilters {
  const q = firstParam(params, "q") ?? ""
  const rawCourse = firstParam(params, "course")
  const course = rawCourse && rawCourse !== "all" ? rawCourse : ""
  const rawType = firstParam(params, "type")
  const type = COURSE_MATERIAL_TYPES.find((item) => item === rawType) ?? "all"
  const rawSort = firstParam(params, "sort")
  const sort =
    DASHBOARD_MATERIAL_SORT_OPTIONS.find((item) => item === rawSort) ?? "newest"
  const page = parsePage(firstParam(params, "page"))
  return { q, course, type, sort, page }
}

export function parseDashboardQuestionsParams(
  params: Record<string, string | string[] | undefined>
): DashboardQuestionsFilters {
  const q = firstParam(params, "q") ?? ""
  const rawCourse = firstParam(params, "course")
  const course = rawCourse && rawCourse !== "all" ? rawCourse : ""
  const rawStatus = firstParam(params, "status")
  const status =
    DASHBOARD_QUESTION_STATUS_OPTIONS.find((item) => item === rawStatus) ??
    "all"
  const rawSort = firstParam(params, "sort")
  const sort =
    DASHBOARD_QUESTION_SORT_OPTIONS.find((item) => item === rawSort) ?? "newest"
  const page = parsePage(firstParam(params, "page"))
  return { q, course, status, sort, page }
}

export function parseDashboardAnswersParams(
  params: Record<string, string | string[] | undefined>
): DashboardAnswersFilters {
  const q = firstParam(params, "q") ?? ""
  const rawCourse = firstParam(params, "course")
  const course = rawCourse && rawCourse !== "all" ? rawCourse : ""
  const rawStatus = firstParam(params, "status")
  const status =
    DASHBOARD_ANSWER_STATUS_OPTIONS.find((item) => item === rawStatus) ?? "all"
  const rawSort = firstParam(params, "sort")
  const sort =
    DASHBOARD_ANSWER_SORT_OPTIONS.find((item) => item === rawSort) ?? "newest"
  const page = parsePage(firstParam(params, "page"))
  return { q, course, status, sort, page }
}

export function defaultDashboardFilters(
  tab: "materials"
): DashboardMaterialsFilters
export function defaultDashboardFilters(
  tab: "questions"
): DashboardQuestionsFilters
export function defaultDashboardFilters(tab: "answers"): DashboardAnswersFilters
export function defaultDashboardFilters(
  tab: DashboardTab
):
  | DashboardMaterialsFilters
  | DashboardQuestionsFilters
  | DashboardAnswersFilters {
  if (tab === "questions") {
    return { q: "", course: "", status: "all", sort: "newest", page: 1 }
  }
  if (tab === "answers") {
    return { q: "", course: "", status: "all", sort: "newest", page: 1 }
  }
  return { q: "", course: "", type: "all", sort: "newest", page: 1 }
}

export function buildDashboardUrl(
  tab: "materials",
  filters: DashboardMaterialsFilters
): string
export function buildDashboardUrl(
  tab: "questions",
  filters: DashboardQuestionsFilters
): string
export function buildDashboardUrl(
  tab: "answers",
  filters: DashboardAnswersFilters
): string
export function buildDashboardUrl(
  tab: DashboardTab,
  filters:
    | DashboardMaterialsFilters
    | DashboardQuestionsFilters
    | DashboardAnswersFilters
): string {
  const params = new URLSearchParams()
  if (tab !== "materials") {
    params.set("tab", tab)
  }
  const trimmedQ = filters.q.trim()
  if (trimmedQ) {
    params.set("q", trimmedQ)
  }
  if (filters.course && filters.course !== "all") {
    params.set("course", filters.course)
  }
  if (tab === "materials") {
    const m = filters as DashboardMaterialsFilters
    if (m.type && m.type !== "all") {
      params.set("type", m.type)
    }
  } else {
    const qa = filters as DashboardQuestionsFilters | DashboardAnswersFilters
    if (qa.status && qa.status !== "all") {
      params.set("status", qa.status)
    }
  }
  if (filters.sort && filters.sort !== "newest") {
    params.set("sort", filters.sort)
  }
  if (filters.page > 1) {
    params.set("page", String(Math.min(OFFSET_MAX_PAGE, filters.page)))
  }
  const qs = params.toString()
  return qs ? `/dashboard?${qs}` : "/dashboard"
}

export function hasActiveDashboardFilters(
  tab: DashboardTab,
  filters:
    | DashboardMaterialsFilters
    | DashboardQuestionsFilters
    | DashboardAnswersFilters
): boolean {
  if (filters.q.trim().length > 0) return true
  if (filters.course && filters.course !== "all") return true
  if (filters.sort !== "newest") return true
  if (tab === "materials") {
    return (filters as DashboardMaterialsFilters).type !== "all"
  }
  return (
    (filters as DashboardQuestionsFilters | DashboardAnswersFilters).status !==
    "all"
  )
}

export function formatEditedLabel(
  editedAt: string | Date | null | undefined
): string | null {
  if (!editedAt) return null
  const date = typeof editedAt === "string" ? new Date(editedAt) : editedAt
  if (Number.isNaN(date.getTime())) return null
  return `Edited ${date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })}`
}

export function formatMatchingCount(
  shown: number,
  total: number,
  singular: string,
  plural: string
): string {
  return `Showing ${shown} of ${total} ${total === 1 ? singular : plural}`
}
