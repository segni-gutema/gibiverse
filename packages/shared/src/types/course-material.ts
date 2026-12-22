import { CATALOG_SORT_OPTIONS, type CatalogSort } from "./pagination"

/**
 * Allowed course material classifications in Gibiverse.
 */
export const COURSE_MATERIAL_TYPES = [
  "exam",
  "notes",
  "slides",
  "assignment",
  "lab",
  "other",
] as const

export const COURSE_MATERIAL_SORT_OPTIONS = CATALOG_SORT_OPTIONS
export type CourseMaterialSort = CatalogSort

export type CourseMaterialType = (typeof COURSE_MATERIAL_TYPES)[number]

/**
 * Allowed academic semesters in Gibiverse.
 */
export const SEMESTERS = ["1", "2", "summer"] as const

export type Semester = (typeof SEMESTERS)[number]

/**
 * File constraint constants.
 */
export const MAX_FILE_SIZE_MB = 50
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024

/**
 * Academic year limits for course materials in Gibiverse.
 */
export const MIN_ACADEMIC_YEAR = 2000
export const MAX_ACADEMIC_YEAR = 2100

export const COURSE_MATERIAL_ALLOWED_EXTENSIONS = [
  ".pdf",
  ".docx",
  ".pptx",
] as const

export type CourseMaterialExtension =
  (typeof COURSE_MATERIAL_ALLOWED_EXTENSIONS)[number]

export const COURSE_MATERIAL_MIME_BY_EXT: Record<
  CourseMaterialExtension,
  string
> = {
  ".pdf": "application/pdf",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}

export const COURSE_MATERIAL_ALLOWED_MIME_TYPES = [
  COURSE_MATERIAL_MIME_BY_EXT[".pdf"],
  COURSE_MATERIAL_MIME_BY_EXT[".docx"],
  COURSE_MATERIAL_MIME_BY_EXT[".pptx"],
] as const

export const COURSE_MATERIAL_ACCEPT =
  COURSE_MATERIAL_ALLOWED_EXTENSIONS.join(",")

export type CourseMaterialPreviewType = "pdf" | "docx" | "download-only"

/**
 * UI Pill labels for CourseMaterialType.
 */
export const courseMaterialTypePillLabels: Record<CourseMaterialType, string> =
  {
    exam: "Exam",
    notes: "Notes",
    slides: "Slides",
    assignment: "Assignment",
    lab: "Lab",
    other: "Other",
  }

/**
 * Select options for CourseMaterialType.
 */
export const courseMaterialTypeOptions: Array<{
  value: CourseMaterialType
  label: string
}> = [
  { value: "exam", label: "Past Exam" },
  { value: "notes", label: "Lecture Notes" },
  { value: "slides", label: "Slides / Deck" },
  { value: "assignment", label: "Assignment" },
  { value: "lab", label: "Lab Material" },
  { value: "other", label: "Other" },
]

/**
 * Academic period regex: e.g. '2026/2027 semester 1', '2026/2027 semester 2', '2026/2027 summer'.
 */
export const ACADEMIC_PERIOD_REGEX = /^\d{4}\/\d{4} (semester [12]|summer)$/

/**
 * Summary view of a course material as returned by the API catalog/list
 * endpoints. Contains only the fields needed for card/list rendering.
 */
export type CourseMaterialSummary = {
  id: string
  title: string
  courseMaterialType: CourseMaterialType
  academicPeriod: string
  createdAt: string | Date
  courseId: string
  courseCode: string
  courseName: string
  universityId: string
  universityName: string
  departmentId: string
}

export type AcademicPeriodOption = {
  value: string
  label: string
}

/**
 * Generates curated rolling academic period choices (defaults to current academic cycle and 5 prior cycles).
 */
export function academicPeriodOptions(
  now = new Date()
): AcademicPeriodOption[] {
  const current = now.getFullYear()
  const options: AcademicPeriodOption[] = []
  for (let i = 0; i < 6; i++) {
    const startYear = current - i
    const endYear = startYear + 1
    const prefix = `${startYear}/${endYear}`
    options.push(
      { value: `${prefix} semester 1`, label: `${prefix} Semester 1` },
      { value: `${prefix} semester 2`, label: `${prefix} Semester 2` },
      { value: `${prefix} summer`, label: `${prefix} Summer` }
    )
  }
  return options
}
