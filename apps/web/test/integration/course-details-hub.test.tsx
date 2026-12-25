import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { CourseDetailsClient } from "../../app/courses/[id]/course-details-client.js"
import type {
  CourseDetailsData,
  CourseMaterialSummary,
  QuestionSummary,
  University,
} from "@gibiverse/shared/types"
import { server, setupMswServer } from "./msw-server.js"

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}))

vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({ data: null, isPending: false }),
}))

setupMswServer()

const COURSE: CourseDetailsData = {
  id: "course_hub_cs201",
  code: "CS201",
  name: "Data Structures",
  universityId: "uni_hub_aau",
  universityName: "Addis Ababa University",
  departmentId: "dept_hub_cs",
  departmentName: "Computer Science",
  materialsCount: 2,
  questionsCount: 1,
}

const UNIVERSITIES: University[] = [
  { id: "uni_hub_aau", name: "Addis Ababa University" },
]

const MATERIAL_1: CourseMaterialSummary = {
  id: "cm_hub_1",
  title: "CS201 Midterm Exam",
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

const MATERIAL_2: CourseMaterialSummary = {
  ...MATERIAL_1,
  id: "cm_hub_2",
  title: "CS201 Lecture Notes",
  courseMaterialType: "notes",
}

const QUESTION_1: QuestionSummary = {
  id: "q_hub_1",
  courseId: COURSE.id,
  courseCode: COURSE.code,
  courseName: COURSE.name,
  studentId: "student_hub_1",
  studentName: "Abebe Bikila",
  title: "How do balanced trees rotate?",
  body: "Explain AVL rotations with an example.",
  answerCount: 2,
  attachmentCount: 0,
  createdAt: "2026-12-02T00:00:00.000Z",
}

beforeEach(() => {
  window.history.replaceState(null, "", "/courses/course_hub_cs201")
})

describe("CourseDetailsClient hub tabs", () => {
  test("renders trimmed course counts, loads paginated materials, filters by type, and lazily loads the Q&A tab", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const materialRequests: Array<{
      courseId: string | null
      type: string | null
      limit: string | null
      cursor: string | null
    }> = []
    const questionRequests: Array<{
      courseId: string | null
      limit: string | null
      cursor: string | null
    }> = []

    server.use(
      http.get("*/api/course-materials", ({ request }) => {
        const params = new URL(request.url).searchParams
        materialRequests.push({
          courseId: params.get("courseId"),
          type: params.get("courseMaterialType"),
          limit: params.get("limit"),
          cursor: params.get("cursor"),
        })
        if (params.get("cursor")) {
          return HttpResponse.json({
            items: [MATERIAL_2],
            nextCursor: null,
            hasMore: false,
          })
        }
        if (params.get("courseMaterialType") === "exam") {
          return HttpResponse.json({
            items: [],
            nextCursor: null,
            hasMore: false,
          })
        }
        return HttpResponse.json({
          items: [MATERIAL_1],
          nextCursor: "m-cursor-2",
          hasMore: true,
        })
      }),
      http.get("*/api/questions", ({ request }) => {
        const params = new URL(request.url).searchParams
        questionRequests.push({
          courseId: params.get("courseId"),
          limit: params.get("limit"),
          cursor: params.get("cursor"),
        })
        return HttpResponse.json({
          items: [QUESTION_1],
          nextCursor: null,
          hasMore: false,
        })
      })
    )

    render(
      <CourseDetailsClient
        course={COURSE}
        universities={UNIVERSITIES}
        initialTab="materials"
        initialMaterials={{
          items: [MATERIAL_1],
          nextCursor: "m-cursor-2",
          hasMore: true,
        }}
        initialQuestions={null}
      />
    )

    expect(screen.getByTestId("header-materials-counter")).toHaveTextContent(
      "2 materials"
    )
    expect(screen.getByTestId("header-qa-counter")).toHaveTextContent("1 Q&A")
    expect(screen.getByTestId("material-item-cm_hub_1")).toBeInTheDocument()
    expect(questionRequests).toHaveLength(0)
    expect(materialRequests).toHaveLength(0)

    await user.click(screen.getByTestId("materials-load-more"))
    expect(
      await screen.findByTestId("material-item-cm_hub_2")
    ).toBeInTheDocument()
    expect(materialRequests[0]).toEqual({
      courseId: COURSE.id,
      type: null,
      limit: "18",
      cursor: "m-cursor-2",
    })
    expect(screen.queryByTestId("materials-load-more")).not.toBeInTheDocument()

    await user.click(screen.getByTestId("type-filter-exam"))
    await waitFor(() => {
      expect(materialRequests).toHaveLength(2)
    })
    expect(materialRequests[1]).toEqual({
      courseId: COURSE.id,
      type: "exam",
      limit: "18",
      cursor: null,
    })
    expect(
      await screen.findByTestId("materials-empty-state")
    ).toHaveTextContent(/No exam uploaded for CS201 yet/i)

    await user.click(screen.getByTestId("tab-qa"))
    expect(
      await screen.findByTestId("question-item-q_hub_1")
    ).toBeInTheDocument()
    expect(questionRequests).toEqual([
      {
        courseId: COURSE.id,
        limit: "20",
        cursor: null,
      },
    ])
    expect(screen.getByTestId("tab-qa")).toHaveTextContent("Academic Q&A")
  })
})
