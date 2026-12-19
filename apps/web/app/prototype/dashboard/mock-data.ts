import type { CourseMaterialType } from "@gibiverse/shared/types"

export type DashboardSection = "contributions" | "account"

export type ContributionTab = "materials" | "questions" | "answers"

export type PrototypeMaterial = {
  id: string
  title: string
  courseMaterialType: CourseMaterialType
  academicPeriod: string
  courseCode: string
  courseName: string
  universityName: string
  createdAt: string
}

export type PrototypeQuestion = {
  id: string
  title: string
  body: string
  courseCode: string
  courseName: string
  universityName: string
  answerCount: number
  hasAcceptedAnswer: boolean
  createdAt: string
}

export type PrototypeAnswer = {
  id: string
  questionId: string
  questionTitle: string
  excerpt: string
  courseCode: string
  universityName: string
  isAccepted: boolean
  createdAt: string
}

export type PrototypeAccountMode = "credential" | "google-only" | "both"

export type PrototypeUserState = {
  name: string
  email: string
  role: "Student"
  image: string | null
  accountMode: PrototypeAccountMode
  hasPassword: boolean
  hasGoogleLinked: boolean
}

export const INITIAL_USER_STATE: PrototypeUserState = {
  name: "Abebe Kebede",
  email: "abebe.kebede@aau.edu.et",
  role: "Student",
  image: null,
  accountMode: "both",
  hasPassword: true,
  hasGoogleLinked: true,
}

const COURSE_POOL = [
  {
    code: "CS201",
    name: "Data Structures & Algorithms",
    university: "Addis Ababa University",
  },
  {
    code: "CS304",
    name: "Operating Systems",
    university: "Addis Ababa University",
  },
  {
    code: "MATH202",
    name: "Linear Algebra II",
    university: "Addis Ababa University",
  },
  {
    code: "SE310",
    name: "Software Architecture",
    university: "Addis Ababa Science & Tech",
  },
  {
    code: "EE215",
    name: "Signals & Systems",
    university: "Jimma University",
  },
] as const

const MATERIAL_TYPES: CourseMaterialType[] = [
  "exam",
  "notes",
  "slides",
  "assignment",
  "lab",
  "other",
]

const PERIODS = [
  "2026/2027 semester 1",
  "2025/2026 semester 2",
  "2025/2026 semester 1",
  "2025/2026 summer",
] as const

export const INITIAL_MATERIALS: PrototypeMaterial[] = Array.from(
  { length: 24 },
  (_, index) => {
    const course = COURSE_POOL[index % COURSE_POOL.length] ?? COURSE_POOL[0]
    const materialType =
      MATERIAL_TYPES[index % MATERIAL_TYPES.length] ?? "notes"
    const period = PERIODS[index % PERIODS.length] ?? PERIODS[0]
    const titles: Record<CourseMaterialType, string> = {
      exam: `${course.code} Midterm Past Exam with Marking Guide`,
      notes: `${course.code} Complete Lecture Notes — Unit ${(index % 5) + 1}`,
      slides: `${course.code} Week ${(index % 8) + 2} Seminar Slides`,
      assignment: `${course.code} Problem Set ${(index % 4) + 1}`,
      lab: `${course.code} Lab Manual & Starter Checklists`,
      other: `${course.code} Quick Formula Reference Sheet`,
    }

    return {
      id: `mat-${index + 1}`,
      title: `${titles[materialType]} #${24 - index}`,
      courseMaterialType: materialType,
      academicPeriod: period,
      courseCode: course.code,
      courseName: course.name,
      universityName: course.university,
      createdAt: new Date(
        Date.UTC(2026, 11, 18 - Math.floor(index / 2), 14 - (index % 12), 0)
      ).toISOString(),
    }
  }
)

export const INITIAL_QUESTIONS: PrototypeQuestion[] = Array.from(
  { length: 14 },
  (_, index) => {
    const course = COURSE_POOL[index % COURSE_POOL.length] ?? COURSE_POOL[0]
    const hasAcceptedAnswer = index % 2 === 0
    const answerCount = hasAcceptedAnswer ? (index % 4) + 1 : index % 3

    const prompts = [
      "How do we prove amortized O(1) insert on dynamic arrays when shrinking at 25% capacity?",
      "Why does page table multi-level lookup reduce memory footprint compared to flat tables?",
      "When diagonalizing a symmetric matrix, are orthogonal eigenvectors always guaranteed?",
      "What is the cleanest way to separate Drizzle schema boundaries from Hono routes?",
      "How to compute the Laplace transform region of convergence for causal vs anti-causal signals?",
    ]

    return {
      id: `q-${index + 1}`,
      title: `${prompts[index % prompts.length]} (${course.code})`,
      body: "Working through the past exam problem set and stuck on the formal proof step between lines 3 and 4.",
      courseCode: course.code,
      courseName: course.name,
      universityName: course.university,
      answerCount,
      hasAcceptedAnswer,
      createdAt: new Date(Date.UTC(2026, 11, 17 - index, 10, 30)).toISOString(),
    }
  }
)

export const INITIAL_ANSWERS: PrototypeAnswer[] = Array.from(
  { length: 26 },
  (_, index) => {
    const course = COURSE_POOL[index % COURSE_POOL.length] ?? COURSE_POOL[0]
    const isAccepted = index % 3 === 0

    return {
      id: `ans-${index + 1}`,
      questionId: `q-${(index % 14) + 1}`,
      questionTitle: `Clarifying ${course.code} proof step #${(index % 7) + 1} for final exam prep`,
      excerpt:
        index % 2 === 0
          ? "Use the potential function Φ = 2n - m after expansion and |m/2 - n| after contraction so every resize pays for itself."
          : "Break the integral into two intervals at t = 0 and check absolute summability before combining the poles.",
      courseCode: course.code,
      universityName: course.university,
      isAccepted,
      createdAt: new Date(
        Date.UTC(2026, 11, 18 - Math.floor(index / 2), 9, 15)
      ).toISOString(),
    }
  }
)

export const ITEMS_PER_PAGE = 20

export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize = ITEMS_PER_PAGE
): {
  items: T[]
  page: number
  totalPages: number
  totalItems: number
} {
  const totalItems = items.length
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const start = (safePage - 1) * pageSize
  return {
    items: items.slice(start, start + pageSize),
    page: safePage,
    totalPages,
    totalItems,
  }
}

export type PrototypeDashboardProps = {
  section: DashboardSection
  contributionTab: ContributionTab
  onNavigateSection: (section: DashboardSection, tab?: ContributionTab) => void
  onNavigateTab: (tab: ContributionTab) => void
  user: PrototypeUserState
  materials: PrototypeMaterial[]
  questions: PrototypeQuestion[]
  answers: PrototypeAnswer[]
  onEditMaterial: (id: string, title: string) => void
  onDeleteMaterial: (id: string) => void
  onEditQuestion: (id: string, title: string) => void
  onDeleteQuestion: (id: string) => void
  onEditAnswer: (id: string, excerpt: string) => void
  onDeleteAnswer: (id: string) => void
  onUpdateUserName: (name: string) => void
  onSetOrChangePassword: (mode: "set" | "change") => void
  onToggleGoogleLink: () => void
  onSwitchAccountMode: (mode: PrototypeAccountMode) => void
  onResetAll: () => void
  onSimulateDeleteAccount: () => void
  lastActionNotice: string | null
}
