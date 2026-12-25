import {
  COURSE_SORT_OPTIONS,
  OFFSET_MAX_PAGE,
  type Course,
  type CourseDetailsData,
  type CourseMaterialType,
  type CourseSummary,
  type Department,
  type ScopedCourseMaterial,
  type ScopedQuestion,
  type University,
} from "@gibiverse/shared/types"

export type {
  Course,
  CourseDetailsData,
  CourseSummary,
  Department,
  ScopedCourseMaterial,
  ScopedQuestion,
  University,
}

export type CourseCardData = CourseSummary

export type ScopedMaterialItem = ScopedCourseMaterial
export type ScopedQuestionItem = ScopedQuestion

/** Pure helper to filter materials by course material type on course details */
export function filterCourseMaterialsByType(
  materials: ScopedCourseMaterial[],
  type?: CourseMaterialType | "all" | "__all__" | string | null
): ScopedCourseMaterial[] {
  if (!type || type === "all" || type === "__all__") return materials
  return materials.filter((m) => m.courseMaterialType === type)
}

/** Pure helper to provide friendly empty state copy on course details tabs */
export function getCourseDetailsEmptyState(
  tab: "materials" | "qa",
  courseCode: string,
  selectedType?: string | null
): { title: string; description: string; actionLabel: string } {
  if (tab === "materials") {
    if (selectedType && selectedType !== "all" && selectedType !== "__all__") {
      return {
        title: `No ${selectedType} uploaded for ${courseCode} yet.`,
        description: `There are currently no ${selectedType} materials available for this course. Be the first student to upload!`,
        actionLabel: "Upload Course Material",
      }
    }
    return {
      title: `No course materials uploaded for ${courseCode} yet`,
      description:
        "Be the first student to share lecture notes, slides, assignments, or past exams for this course.",
      actionLabel: "Upload Course Material",
    }
  }
  return {
    title: `No questions asked in ${courseCode} yet`,
    description:
      "Have an academic question or need clarification on an academic question or course material? Start the community discussion.",
    actionLabel: "Ask a Question",
  }
}

export type { CourseSortOption }
type CourseSortOption = (typeof COURSE_SORT_OPTIONS)[number]

export const COURSE_DIRECTORY_PAGE_SIZE = 18

export type CourseDirectoryFilters = {
  q: string
  universityId: string | null
  departmentId: string | null
  sort: CourseSortOption
  page: number
}

export const DEFAULT_COURSE_DIRECTORY_FILTERS: CourseDirectoryFilters = {
  q: "",
  universityId: null,
  departmentId: null,
  sort: "code-asc",
  page: 1,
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

export function parseCourseDirectorySearchParams(
  searchParams: Record<string, string | string[] | undefined>
): CourseDirectoryFilters {
  const q = firstParam(searchParams.q) ?? ""
  const rawSort = firstParam(searchParams.sort)
  const explicitSort = COURSE_SORT_OPTIONS.find((s) => s === rawSort)
  const parsedPage = Number.parseInt(firstParam(searchParams.page) ?? "1", 10)
  const page = Number.isFinite(parsedPage)
    ? Math.min(OFFSET_MAX_PAGE, Math.max(1, parsedPage))
    : 1
  return {
    q,
    universityId: firstParam(searchParams.universityId),
    departmentId: firstParam(searchParams.departmentId),
    sort: explicitSort ?? (q ? "relevance" : "code-asc"),
    page,
  }
}

export function isDefaultCourseDirectoryFilters(
  filters: CourseDirectoryFilters
): boolean {
  return (
    !filters.q.trim() &&
    !filters.universityId &&
    !filters.departmentId &&
    filters.sort === "code-asc" &&
    filters.page === 1
  )
}

export function courseDirectoryFiltersToSearchParams(
  filters: CourseDirectoryFilters
): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.q.trim()) params.set("q", filters.q.trim())
  if (filters.universityId) params.set("universityId", filters.universityId)
  if (filters.departmentId) params.set("departmentId", filters.departmentId)
  if (filters.sort && filters.sort !== "code-asc") {
    params.set("sort", filters.sort)
  }
  if (filters.page > 1) {
    params.set("page", String(Math.min(OFFSET_MAX_PAGE, filters.page)))
  }
  return params
}

export function buildCourseDirectoryUrl(
  filters: CourseDirectoryFilters
): string {
  const qs = courseDirectoryFiltersToSearchParams(filters).toString()
  return qs ? `/courses?${qs}` : "/courses"
}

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

import { filterCoursesByUniversity } from "@/lib/course-filters"

export { filterCoursesByUniversity }

/** Pure helper: courses belonging to a department (empty when no department). */
export function filterCoursesByDepartment(
  courses: Course[],
  departmentId: string | null | undefined
): Course[] {
  if (!departmentId) return []
  return courses.filter((course) => course.departmentId === departmentId)
}

export function groupCoursesByDepartment(
  departments: Department[],
  courses: Course[]
): Array<Department & { courses: Course[] }> {
  return departments.map((department) => ({
    ...department,
    courses: courses
      .filter((course) => course.departmentId === department.id)
      .sort((a, b) => a.code.localeCompare(b.code)),
  }))
}

function isAllOrEmpty(val?: string | null): boolean {
  return !val || val === "all" || val === "__all__"
}

/** Scopes department list to selected university (or all if none/all specified). */
export function getAvailableDepartments(
  departments: Department[],
  universityId?: string | null
): Department[] {
  if (isAllOrEmpty(universityId)) {
    return departments
  }
  return departments.filter((dept) => dept.universityId === universityId)
}

/** Checks whether a department belongs to the specified university. */
export function isDepartmentCompatibleWithUniversity(
  departments: Department[],
  departmentId: string,
  universityId: string
): boolean {
  if (isAllOrEmpty(universityId)) return true
  const dept = departments.find((d) => d.id === departmentId)
  return dept ? dept.universityId === universityId : false
}

/** Pure formatter for Course Material counter */
export function formatMaterialsCount(count: number): {
  label: string
  count: number
  isZero: boolean
} {
  const isZero = count === 0
  const label = isZero
    ? "0 materials"
    : count === 1
      ? "1 material"
      : `${count} materials`
  return { label, count, isZero }
}

/** Pure formatter for Q&A counter */
export function formatQuestionsCount(count: number): {
  label: string
  count: number
  isZero: boolean
} {
  const isZero = count === 0
  const label = isZero ? "0 Q&As" : count === 1 ? "1 Q&A" : `${count} Q&As`
  return { label, count, isZero }
}

/** Pure filter & sort engine for course grids */
export function filterCourses(
  courses: CourseCardData[],
  options: {
    universityId?: string | null
    departmentId?: string | null
    searchQuery?: string
    sortBy?: CourseSortOption
  } = {}
): CourseCardData[] {
  const {
    universityId,
    departmentId,
    searchQuery,
    sortBy = "code-asc",
  } = options

  const cleanedQuery = searchQuery?.trim().toLowerCase()

  const filtered = courses.filter((course) => {
    // University filter
    if (!isAllOrEmpty(universityId) && course.universityId !== universityId) {
      return false
    }

    // Department filter
    if (!isAllOrEmpty(departmentId) && course.departmentId !== departmentId) {
      return false
    }

    // Text search filter (course code or course name)
    if (cleanedQuery) {
      const matchCode = course.code.toLowerCase().includes(cleanedQuery)
      const matchName = course.name.toLowerCase().includes(cleanedQuery)
      if (!matchCode && !matchName) {
        return false
      }
    }

    return true
  })

  // Sorting
  return filtered.sort((a, b) => {
    switch (sortBy) {
      case "relevance":
        return a.code.localeCompare(b.code)
      case "materials-desc":
        return (
          b.materialsCount - a.materialsCount || a.code.localeCompare(b.code)
        )
      case "qa-desc":
        return (
          b.questionsCount - a.questionsCount || a.code.localeCompare(b.code)
        )
      case "code-asc":
      default:
        return a.code.localeCompare(b.code)
    }
  })
}
