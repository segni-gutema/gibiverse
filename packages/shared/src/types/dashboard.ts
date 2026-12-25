import type { AttachmentSummary } from "./attachment"
import type { CourseMaterialType } from "./course-material"
import type { OffsetPage } from "./pagination"

export const DASHBOARD_PAGE_SIZE = 20

export const DASHBOARD_TABS = ["materials", "questions", "answers"] as const
export type DashboardTab = (typeof DASHBOARD_TABS)[number]

export const DASHBOARD_MATERIAL_SORT_OPTIONS = [
  "newest",
  "oldest",
  "title-asc",
] as const
export type DashboardMaterialSort =
  (typeof DASHBOARD_MATERIAL_SORT_OPTIONS)[number]

export const DASHBOARD_QUESTION_STATUS_OPTIONS = [
  "all",
  "accepted",
  "open",
  "unanswered",
] as const
export type DashboardQuestionStatus =
  (typeof DASHBOARD_QUESTION_STATUS_OPTIONS)[number]

export const DASHBOARD_QUESTION_SORT_OPTIONS = [
  "newest",
  "oldest",
  "most-answers",
] as const
export type DashboardQuestionSort =
  (typeof DASHBOARD_QUESTION_SORT_OPTIONS)[number]

export const DASHBOARD_ANSWER_STATUS_OPTIONS = ["all", "accepted"] as const
export type DashboardAnswerStatus =
  (typeof DASHBOARD_ANSWER_STATUS_OPTIONS)[number]

export const DASHBOARD_ANSWER_SORT_OPTIONS = [
  "newest",
  "oldest",
  "accepted-first",
] as const
export type DashboardAnswerSort = (typeof DASHBOARD_ANSWER_SORT_OPTIONS)[number]

export type DashboardCounts = {
  materials: number
  questions: number
  answers: number
}

export type DashboardCourseOption = {
  id: string
  code: string
  name: string
}

export type DashboardCourseMaterialItem = {
  id: string
  title: string
  courseMaterialType: CourseMaterialType
  academicPeriod: string
  fileName: string
  mimeType: string
  fileSize: number
  courseId: string
  courseCode: string
  courseName: string
  universityId: string
  universityName: string
  createdAt: string
  updatedAt: string
  editedAt: string | null
}

export type DashboardQuestionItem = {
  id: string
  title: string
  body: string
  courseId: string
  courseCode: string
  courseName: string
  universityId: string
  universityName: string
  answerCount: number
  acceptedAnswerId: string | null
  attachmentCount: number
  attachments: AttachmentSummary[]
  createdAt: string
  updatedAt: string
  editedAt: string | null
}

export type DashboardAnswerItem = {
  id: string
  body: string
  questionId: string
  questionTitle: string
  courseId: string
  courseCode: string
  courseName: string
  universityId: string
  universityName: string
  isAccepted: boolean
  studentName: string
  attachmentCount: number
  attachments: AttachmentSummary[]
  createdAt: string
  updatedAt: string
  editedAt: string | null
}

export type DashboardListResponse<T> = OffsetPage<T> & {
  counts: DashboardCounts
  courses: DashboardCourseOption[]
}

export const dashboardMaterialSortOptions: Array<{
  value: DashboardMaterialSort
  label: string
}> = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "title-asc", label: "Title (A–Z)" },
]

export const dashboardQuestionStatusOptions: Array<{
  value: DashboardQuestionStatus
  label: string
}> = [
  { value: "all", label: "All Statuses" },
  { value: "accepted", label: "Has Accepted Answer" },
  { value: "open", label: "Open (No Accepted)" },
  { value: "unanswered", label: "Unanswered" },
]

export const dashboardQuestionSortOptions: Array<{
  value: DashboardQuestionSort
  label: string
}> = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "most-answers", label: "Most Answers" },
]

export const dashboardAnswerStatusOptions: Array<{
  value: DashboardAnswerStatus
  label: string
}> = [
  { value: "all", label: "All Answers" },
  { value: "accepted", label: "Accepted Answer only" },
]

export const dashboardAnswerSortOptions: Array<{
  value: DashboardAnswerSort
  label: string
}> = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "accepted-first", label: "Accepted first" },
]
