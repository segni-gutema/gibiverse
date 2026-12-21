// PROTOTYPE ONLY — shared prop contracts for the three layout variants.

export type FilterKind =
  | "questions"
  | "materials"
  | "courses"
  | "search-questions"
  | "search-materials"
  | "search-courses"

export type FilterBarProps = {
  kind: FilterKind
  universityId: string | null
  courseId: string | null
  departmentId: string | null
  onUniversityChange: (id: string | null) => void
  onCourseChange: (id: string | null) => void
  onDepartmentChange: (id: string | null) => void
  sort: string
  onSortChange: (sort: string) => void
  materialType: string
  onMaterialTypeChange: (type: string) => void
  unanswered: boolean
  onUnansweredChange: (value: boolean) => void
  onReset: () => void
  hasActiveFilters: boolean
}

export type Attachment = {
  id: string
  url: string
  mimeType: string
  fileSize: number
  altText: string | null
  sortOrder: number
}

export type GalleryProps = {
  attachments: Attachment[]
  /** used for the accessible fallback alt text */
  fallbackTitle: string
}

export type DraftAttachment = {
  id: string
  url: string
  fileName: string
  fileSize: number
  altText: string
}

export type UploadTrayProps = {
  items: DraftAttachment[]
  onAdd: () => void
  onRemove: (id: string) => void
  onAltTextChange: (id: string, altText: string) => void
  /** shown in the composer, e.g. under the preview pane */
  compact?: boolean
}

export const MAX_ATTACHMENTS = 4
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024

export function fallbackAltText(title: string, index: number) {
  return `Attachment ${index + 1} for ${title}`
}

export function formatBytes(bytes: number) {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`
  return `${Math.round(bytes / 1000)} KB`
}
