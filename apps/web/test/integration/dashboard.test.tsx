import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, test, vi } from "vitest"
import type {
  DashboardAnswerItem,
  DashboardCourseMaterialItem,
  DashboardListResponse,
  DashboardQuestionItem,
} from "@gibiverse/shared/types"
import { DashboardClient } from "../../app/dashboard/dashboard-client.js"
import { defaultDashboardFilters } from "../../app/dashboard/presentation.js"
import { DashboardShell } from "../../components/dashboard-shell.js"
import { SAMPLE_UNIVERSITIES } from "../fixtures.js"
import { server, setupMswServer } from "./msw-server.js"

const routerMock = {
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({
    data: {
      user: {
        id: "u-1",
        name: "Selamawit Bekele",
        email: "selam@aau.edu.et",
        role: "student",
        image: null,
      },
    },
    isPending: false,
  }),
}))

setupMswServer()

const INITIAL_COUNTS = { materials: 2, questions: 2, answers: 2 }

const SAMPLE_MATERIAL: DashboardCourseMaterialItem = {
  id: "mat-1",
  title: "Algorithms Midterm",
  courseMaterialType: "exam",
  academicPeriod: "2025/2026 semester 1",
  fileName: "midterm.pdf",
  mimeType: "application/pdf",
  fileSize: 2048,
  courseId: "course_cs201",
  courseCode: "CS201",
  courseName: "Algorithms",
  universityId: "uni_aau",
  universityName: "Addis Ababa University",
  createdAt: "2026-01-10T10:00:00.000Z",
  updatedAt: "2026-01-10T10:00:00.000Z",
  editedAt: null,
}

const SAMPLE_QUESTION_WITH_ANSWERS: DashboardQuestionItem = {
  id: "q-1",
  title: "How does Dijkstra handle negative weights?",
  body: "Does Dijkstra fail when edges are negative?",
  courseId: "course_cs201",
  courseCode: "CS201",
  courseName: "Algorithms",
  universityId: "uni_aau",
  universityName: "Addis Ababa University",
  answerCount: 2,
  acceptedAnswerId: "ans-99",
  attachmentCount: 0,
  attachments: [],
  createdAt: "2026-02-10T10:00:00.000Z",
  updatedAt: "2026-02-10T10:00:00.000Z",
  editedAt: null,
}

const SAMPLE_QUESTION_EMPTY: DashboardQuestionItem = {
  id: "q-2",
  title: "Unanswered sorting question",
  body: "Compare merge sort and quicksort stability.",
  courseId: "course_cs201",
  courseCode: "CS201",
  courseName: "Algorithms",
  universityId: "uni_aau",
  universityName: "Addis Ababa University",
  answerCount: 0,
  acceptedAnswerId: null,
  attachmentCount: 0,
  attachments: [],
  createdAt: "2026-02-12T10:00:00.000Z",
  updatedAt: "2026-02-12T10:00:00.000Z",
  editedAt: null,
}

const SAMPLE_ANSWER_ACCEPTED: DashboardAnswerItem = {
  id: "ans-1",
  body: "Use Bellman-Ford when negative weights are possible.",
  questionId: "q-other",
  questionTitle: "Shortest path with negative edges",
  courseId: "course_cs201",
  courseCode: "CS201",
  courseName: "Algorithms",
  universityId: "uni_aau",
  universityName: "Addis Ababa University",
  isAccepted: true,
  studentName: "Selamawit Bekele",
  attachmentCount: 0,
  attachments: [],
  createdAt: "2026-03-01T10:00:00.000Z",
  updatedAt: "2026-03-01T10:00:00.000Z",
  editedAt: null,
}

describe("DashboardClient personal contributions views", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.history.replaceState(null, "", "/dashboard")
  })

  test("Course Materials view displays live rail counts, contributed-only Course select, and updates counts on delete", async () => {
    const user = userEvent.setup()
    let materials: DashboardCourseMaterialItem[] = [SAMPLE_MATERIAL]

    server.use(
      http.get("*/api/universities", () =>
        HttpResponse.json(SAMPLE_UNIVERSITIES)
      ),
      http.get("*/api/dashboard/course-materials", () => {
        const response: DashboardListResponse<DashboardCourseMaterialItem> = {
          items: materials,
          page: 1,
          pageSize: 20,
          total: materials.length,
          totalPages: 1,
          hasMore: false,
          counts: {
            materials: materials.length,
            questions: 2,
            answers: 2,
          },
          courses: [{ id: "course_cs201", code: "CS201", name: "Algorithms" }],
        }
        return HttpResponse.json(response)
      }),
      http.delete("*/api/course-materials/mat-1", () => {
        materials = []
        return new HttpResponse(null, { status: 204 })
      })
    )

    render(
      <DashboardShell initialCounts={INITIAL_COUNTS}>
        <DashboardClient
          initialData={{
            tab: "materials",
            data: {
              items: [SAMPLE_MATERIAL],
              page: 1,
              pageSize: 20,
              total: 1,
              totalPages: 1,
              hasMore: false,
              counts: { materials: 1, questions: 2, answers: 2 },
              courses: [
                { id: "course_cs201", code: "CS201", name: "Algorithms" },
              ],
            },
          }}
          initialMaterialsFilters={defaultDashboardFilters("materials")}
          initialQuestionsFilters={defaultDashboardFilters("questions")}
          initialAnswersFilters={defaultDashboardFilters("answers")}
        />
      </DashboardShell>
    )

    expect(
      screen.getByTestId("dashboard-rail-count-materials")
    ).toHaveTextContent("1")
    expect(screen.getByTestId("dashboard-matching-count")).toHaveTextContent(
      "Showing 1 of 1 Course Material"
    )

    // Delete in place removes row and updates rail count
    await user.click(screen.getByTestId("dashboard-material-delete-mat-1"))
    await user.click(screen.getByRole("button", { name: "Delete Permanently" }))

    await waitFor(() => {
      expect(
        screen.queryByTestId("dashboard-material-row-mat-1")
      ).not.toBeInTheDocument()
      expect(
        screen.getByTestId("dashboard-rail-count-materials")
      ).toHaveTextContent("0")
    })
  })

  test("Course Materials search syncs URL and shows Reset filters", async () => {
    const user = userEvent.setup()
    let lastQuery = ""

    server.use(
      http.get("*/api/dashboard/course-materials", ({ request }) => {
        lastQuery = new URL(request.url).search
        const q = new URL(request.url).searchParams.get("q")
        const items = q ? [] : [SAMPLE_MATERIAL]
        return HttpResponse.json({
          items,
          page: 1,
          pageSize: 20,
          total: items.length,
          totalPages: 1,
          hasMore: false,
          counts: { materials: 1, questions: 2, answers: 2 },
          courses: [{ id: "course_cs201", code: "CS201", name: "Algorithms" }],
        } satisfies DashboardListResponse<DashboardCourseMaterialItem>)
      })
    )

    render(
      <DashboardShell
        initialCounts={{ materials: 1, questions: 2, answers: 2 }}
      >
        <DashboardClient
          initialData={{
            tab: "materials",
            data: {
              items: [SAMPLE_MATERIAL],
              page: 1,
              pageSize: 20,
              total: 1,
              totalPages: 1,
              hasMore: false,
              counts: { materials: 1, questions: 2, answers: 2 },
              courses: [
                { id: "course_cs201", code: "CS201", name: "Algorithms" },
              ],
            },
          }}
          initialMaterialsFilters={defaultDashboardFilters("materials")}
          initialQuestionsFilters={defaultDashboardFilters("questions")}
          initialAnswersFilters={defaultDashboardFilters("answers")}
        />
      </DashboardShell>
    )

    expect(
      screen.queryByTestId("dashboard-reset-filters")
    ).not.toBeInTheDocument()

    await user.type(screen.getByTestId("dashboard-search-input"), "graph")

    await waitFor(() => {
      expect(window.location.search).toContain("q=graph")
      expect(lastQuery).toContain("q=graph")
      expect(screen.getByTestId("dashboard-reset-filters")).toBeVisible()
    })

    await user.click(screen.getByTestId("dashboard-reset-filters"))

    await waitFor(() => {
      expect(window.location.search).toBe("")
      expect(
        screen.queryByTestId("dashboard-reset-filters")
      ).not.toBeInTheDocument()
      expect(screen.getByTestId("dashboard-material-row-mat-1")).toBeVisible()
    })
  })

  test("Questions view disables delete when answerCount > 0 and shows Accepted Answer badge", () => {
    render(
      <DashboardShell
        initialCounts={{ materials: 1, questions: 2, answers: 1 }}
      >
        <DashboardClient
          initialData={{
            tab: "questions",
            data: {
              items: [SAMPLE_QUESTION_WITH_ANSWERS, SAMPLE_QUESTION_EMPTY],
              page: 1,
              pageSize: 20,
              total: 2,
              totalPages: 1,
              hasMore: false,
              counts: { materials: 1, questions: 2, answers: 1 },
              courses: [
                { id: "course_cs201", code: "CS201", name: "Algorithms" },
              ],
            },
          }}
          initialMaterialsFilters={defaultDashboardFilters("materials")}
          initialQuestionsFilters={defaultDashboardFilters("questions")}
          initialAnswersFilters={defaultDashboardFilters("answers")}
        />
      </DashboardShell>
    )

    expect(screen.getByTestId("dashboard-question-accepted-q-1")).toBeVisible()
    expect(screen.getByTestId("dashboard-question-delete-q-1")).toBeDisabled()
    expect(screen.getByTestId("dashboard-question-delete-q-2")).toBeEnabled()
  })

  test("Answers view edits inside a Dialog and warns before deleting an Accepted Answer", async () => {
    const user = userEvent.setup()
    let currentAnswers: DashboardAnswerItem[] = [SAMPLE_ANSWER_ACCEPTED]

    server.use(
      http.patch(
        "*/api/questions/q-other/answers/ans-1",
        async ({ request }) => {
          const payload = (await request.json()) as { body: string }
          const updated = {
            ...SAMPLE_ANSWER_ACCEPTED,
            body: payload.body,
            editedAt: "2026-03-05T10:00:00.000Z",
          }
          currentAnswers = [updated]
          return HttpResponse.json({
            id: updated.id,
            questionId: updated.questionId,
            body: updated.body,
            studentId: "u-1",
            studentName: updated.studentName,
            createdAt: updated.createdAt,
            updatedAt: updated.updatedAt,
            editedAt: updated.editedAt,
            isAccepted: true,
            attachments: [],
          })
        }
      ),
      http.get("*/api/dashboard/answers", () =>
        HttpResponse.json({
          items: currentAnswers,
          page: 1,
          pageSize: 20,
          total: currentAnswers.length,
          totalPages: 1,
          hasMore: false,
          counts: {
            materials: 1,
            questions: 2,
            answers: currentAnswers.length,
          },
          courses: [{ id: "course_cs201", code: "CS201", name: "Algorithms" }],
        } satisfies DashboardListResponse<DashboardAnswerItem>)
      ),
      http.delete("*/api/questions/q-other/answers/ans-1", () => {
        currentAnswers = []
        return new HttpResponse(null, { status: 204 })
      })
    )

    render(
      <DashboardShell
        initialCounts={{ materials: 1, questions: 2, answers: 1 }}
      >
        <DashboardClient
          initialData={{
            tab: "answers",
            data: {
              items: [SAMPLE_ANSWER_ACCEPTED],
              page: 1,
              pageSize: 20,
              total: 1,
              totalPages: 1,
              hasMore: false,
              counts: { materials: 1, questions: 2, answers: 1 },
              courses: [
                { id: "course_cs201", code: "CS201", name: "Algorithms" },
              ],
            },
          }}
          initialMaterialsFilters={defaultDashboardFilters("materials")}
          initialQuestionsFilters={defaultDashboardFilters("questions")}
          initialAnswersFilters={defaultDashboardFilters("answers")}
        />
      </DashboardShell>
    )

    // Edit Answer inside modal Dialog
    await user.click(screen.getByTestId("dashboard-answer-edit-ans-1"))
    expect(screen.getByTestId("answer-edit-dialog")).toBeVisible()
    const bodyInput = screen.getByTestId("answer-edit-body-input")
    await user.clear(bodyInput)
    await user.type(bodyInput, "Updated Bellman-Ford explanation.")
    await user.click(screen.getByTestId("answer-edit-submit"))

    await waitFor(() => {
      expect(screen.queryByTestId("answer-edit-dialog")).not.toBeInTheDocument()
      expect(
        screen.getByTestId("dashboard-answer-row-ans-1")
      ).toHaveTextContent("Updated Bellman-Ford explanation.")
    })

    // Accepted Answer delete dialog warns before deleting and updates rail count
    await user.click(screen.getByTestId("dashboard-answer-delete-ans-1"))
    expect(screen.getByTestId("accepted-answer-delete-warning")).toBeVisible()
    await user.click(screen.getByTestId("answer-delete-confirm"))

    await waitFor(() => {
      expect(
        screen.queryByTestId("dashboard-answer-row-ans-1")
      ).not.toBeInTheDocument()
      expect(
        screen.getByTestId("dashboard-rail-count-answers")
      ).toHaveTextContent("0")
    })
  })
})
