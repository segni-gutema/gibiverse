import {
  courseMaterialDownloadUrl,
  courseMaterialPreviewUrl,
  type Client,
  type InferResponseType,
} from "@gibiverse/api-client"
import { formatAcademicPeriod } from "@gibiverse/shared/utils"
import { formatRelativeUploadDate } from "@/lib/formatters"
import {
  COURSE_MATERIAL_SORT_OPTIONS,
  COURSE_MATERIAL_TYPES,
  type CourseMaterialPreviewType,
  type CourseMaterialSort,
  type CourseMaterialSummary,
  type CourseMaterialType,
} from "@gibiverse/shared/types"

export type { CourseMaterialPreviewType, CourseMaterialSort }

export { formatAcademicPeriod, formatRelativeUploadDate }

export type CourseMaterialFilters = {
  courseMaterialType?: CourseMaterialType | null
  universityId: string | null
  departmentId?: string | null
  courseId: string | null
  sort?: CourseMaterialSort
}

export type CourseMaterialEmptyState = {
  title: string
  description: string
}

export type CatalogCourseMaterial = Omit<
  CourseMaterialSummary,
  "courseMaterialType"
> & {
  courseMaterialType: CourseMaterialType | string
}

export function hasActiveCatalogFilters(
  filters: CourseMaterialFilters
): boolean {
  return Boolean(
    filters.courseMaterialType ||
    filters.universityId ||
    filters.departmentId ||
    filters.courseId
  )
}

export function isDefaultCourseMaterialFilters(
  filters: CourseMaterialFilters
): boolean {
  return (
    !hasActiveCatalogFilters(filters) &&
    (!filters.sort || filters.sort === "newest")
  )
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

export function parseCourseMaterialSearchParams(
  searchParams: Record<string, string | string[] | undefined>
): CourseMaterialFilters {
  const rawType = firstParam(searchParams.courseMaterialType)
  const courseMaterialType = COURSE_MATERIAL_TYPES.find((t) => t === rawType)
  const rawSort = firstParam(searchParams.sort)
  const sort =
    COURSE_MATERIAL_SORT_OPTIONS.find((s) => s === rawSort) ?? "newest"
  return {
    courseMaterialType: courseMaterialType ?? null,
    universityId: firstParam(searchParams.universityId),
    departmentId: firstParam(searchParams.departmentId),
    courseId: firstParam(searchParams.courseId),
    sort,
  }
}

export function courseMaterialFiltersToSearchParams(
  filters: CourseMaterialFilters
): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.courseMaterialType) {
    params.set("courseMaterialType", filters.courseMaterialType)
  }
  if (filters.universityId) params.set("universityId", filters.universityId)
  if (filters.departmentId) params.set("departmentId", filters.departmentId)
  if (filters.courseId) params.set("courseId", filters.courseId)
  if (filters.sort && filters.sort !== "newest") {
    params.set("sort", filters.sort)
  }
  return params
}

export function catalogEmptyState(
  filters: CourseMaterialFilters
): CourseMaterialEmptyState {
  if (hasActiveCatalogFilters(filters)) {
    return {
      title: "No course materials match these filters",
      description:
        "Try clearing or adjusting the course material type, university, or course filters.",
    }
  }

  return {
    title: "No course materials yet",
    description:
      "Be the first to upload past exams, notes, or slides for your courses.",
  }
}

export function buildCourseMaterialsQuery(
  filters: CourseMaterialFilters
): string {
  const params = courseMaterialFiltersToSearchParams(filters)
  const qs = params.toString()
  return qs ? `/api/course-materials?${qs}` : "/api/course-materials"
}

export type CourseMaterialDetail = InferResponseType<
  Client["api"]["course-materials"][":id"]["$get"],
  200
>

export const UPLOAD_COURSE_MATERIAL_PATH = "/course-materials/upload"

export function getUploadSignInHref(
  callbackPath: string = UPLOAD_COURSE_MATERIAL_PATH
): string {
  const callbackUrl = encodeURIComponent(callbackPath)
  return `/sign-in?callbackUrl=${callbackUrl}`
}

export { courseMaterialPreviewUrl, courseMaterialDownloadUrl }

export function resolvePreviewType(
  fileName: string,
  mimeType: string
): CourseMaterialPreviewType {
  const name = fileName.toLowerCase()
  const extension = "." + (name.split(".").pop() ?? "")
  if (extension === ".pdf" || mimeType === "application/pdf") {
    return "pdf"
  }
  if (
    extension === ".docx" ||
    mimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "docx"
  }
  return "download-only"
}

export function resolveFormatLabel(
  previewType: CourseMaterialPreviewType,
  fileName: string
): string {
  const name = fileName.toLowerCase()
  const extension = "." + (name.split(".").pop() ?? "")
  if (previewType === "pdf") return "PDF Document"
  if (previewType === "docx") return "Word Document"
  if (extension === ".pptx") return "PowerPoint Presentation (Download-only)"
  return "Document"
}
