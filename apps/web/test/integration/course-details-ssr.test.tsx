import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"
import type { CourseDetailsData, University } from "@gibiverse/shared/types"

const mockCourseGet = vi.fn()
const mockUniversitiesGet = vi.fn()
const mockMaterialsGet = vi.fn()
const mockQuestionsGet = vi.fn()
const mockGetServerClient = vi.fn()
const notFoundMock = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND")
})

vi.mock("next/navigation", () => ({
  notFound: () => notFoundMock(),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}))

vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({ data: null, isPending: false }),
}))

vi.mock("@/lib/server-api-client", async () => {
  const actual = await vi.importActual<
    typeof import("../../lib/server-api-client.js")
  >("@/lib/server-api-client")
  return {
    ...actual,
    getServerClient: () => mockGetServerClient(),
  }
})

import CourseDetailsPage from "../../app/courses/[id]/page.js"

const COURSE: CourseDetailsData = {
  id: "course_ssr_hub",
  code: "CS301",
  name: "Operating Systems",
  universityId: "uni_ssr_hub",
  universityName: "Addis Ababa University",
  departmentId: "dept_ssr_cs",
  departmentName: "Computer Science",
  materialsCount: 3,
  questionsCount: 2,
}

const UNIVERSITIES: University[] = [
  { id: "uni_ssr_hub", name: "Addis Ababa University" },
]

const MATERIAL = {
  id: "cm_ssr_hub",
  title: "OS Final Exam",
  courseMaterialType: "exam",
  academicPeriod: "2025/2026 semester 1",
  createdAt: "2026-12-01T00:00:00.000Z",
  courseId: COURSE.id,
  courseCode: COURSE.code,
  courseName: COURSE.name,
  universityId: COURSE.universityId,
  universityName: COURSE.universityName,
  departmentId: COURSE.departmentId,
}

const QUESTION = {
  id: "q_ssr_hub",
  courseId: COURSE.id,
  courseCode: COURSE.code,
  courseName: COURSE.name,
  studentId: "student_ssr_hub",
  studentName: "Tigist Haile",
  title: "How does page replacement work?",
  body: "Explain LRU.",
  answerCount: 1,
  attachmentCount: 0,
  createdAt: "2026-12-02T00:00:00.000Z",
}

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  mockGetServerClient.mockResolvedValue({
    api: {
      universities: { $get: mockUniversitiesGet },
      courses: { [":id"]: { $get: mockCourseGet } },
      "course-materials": { $get: mockMaterialsGet },
      questions: { $get: mockQuestionsGet },
    },
  })
  mockCourseGet.mockResolvedValue(jsonResponse(COURSE))
  mockUniversitiesGet.mockResolvedValue(jsonResponse(UNIVERSITIES))
  mockMaterialsGet.mockResolvedValue(
    jsonResponse({
      items: [MATERIAL],
      nextCursor: null,
      hasMore: false,
    })
  )
  mockQuestionsGet.mockResolvedValue(
    jsonResponse({
      items: [QUESTION],
      nextCursor: null,
      hasMore: false,
    })
  )
})

describe("CourseDetailsPage SSR preloading", () => {
  test("preloads only page 1 of the active Materials tab", async () => {
    render(
      await CourseDetailsPage({
        params: Promise.resolve({ id: COURSE.id }),
      })
    )

    expect(mockCourseGet).toHaveBeenCalledWith({ param: { id: COURSE.id } })
    expect(mockMaterialsGet).toHaveBeenCalledTimes(1)
    expect(mockMaterialsGet).toHaveBeenCalledWith({
      query: {
        courseId: COURSE.id,
        limit: "18",
      },
    })
    expect(mockQuestionsGet).not.toHaveBeenCalled()
    expect(mockUniversitiesGet).toHaveBeenCalledTimes(1)

    expect(screen.getByTestId("header-materials-counter")).toHaveTextContent(
      "3 materials"
    )
    expect(screen.getByTestId("header-qa-counter")).toHaveTextContent("2 Q&As")
    expect(screen.getByTestId("material-item-cm_ssr_hub")).toBeInTheDocument()
    expect(
      screen.queryByTestId("question-item-q_ssr_hub")
    ).not.toBeInTheDocument()
  })

  test("preloads only page 1 of the active Q&A tab when ?tab=qa", async () => {
    render(
      await CourseDetailsPage({
        params: Promise.resolve({ id: COURSE.id }),
        searchParams: Promise.resolve({ tab: "qa" }),
      })
    )

    expect(mockMaterialsGet).not.toHaveBeenCalled()
    expect(mockQuestionsGet).toHaveBeenCalledTimes(1)
    expect(mockQuestionsGet).toHaveBeenCalledWith({
      query: {
        courseId: COURSE.id,
        limit: "20",
      },
    })

    expect(screen.getByTestId("question-item-q_ssr_hub")).toBeInTheDocument()
    expect(
      screen.queryByTestId("material-item-cm_ssr_hub")
    ).not.toBeInTheDocument()
  })
})
