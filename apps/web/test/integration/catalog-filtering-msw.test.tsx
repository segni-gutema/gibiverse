import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { describe, expect, test } from "vitest"
import { CourseMaterialCatalogClient } from "../../app/course-materials/course-material-catalog-client.js"
import { QuestionCatalogClient } from "../../app/questions/question-catalog-client.js"
import type { CatalogCourseMaterial } from "../../app/course-materials/presentation.js"
import type { CatalogQuestion } from "../../app/questions/presentation.js"
import { SAMPLE_COURSES, SAMPLE_UNIVERSITIES } from "../fixtures.js"
import { createDeferred, server, setupMswServer } from "./msw-server.js"

setupMswServer(
  http.get("*/api/auth/get-session", () => HttpResponse.json(null))
)

const INITIAL_MATERIALS: CatalogCourseMaterial[] = [
  {
    id: "cm-1",
    title: "CS101 Midterm Exam",
    courseMaterialType: "exam",
    academicPeriod: "2025/2026 semester 1",
    createdAt: "2026-11-10T12:00:00.000Z",
    courseId: "course_cs101",
    courseCode: "CS101",
    courseName: "Introduction to Computer Science",
    universityId: "uni_aau",
    universityName: "Addis Ababa University",
    departmentId: "dept_cs",
  },
]

const INITIAL_QUESTIONS: CatalogQuestion[] = [
  {
    id: "q-1",
    courseId: "course_cs101",
    courseCode: "CS101",
    courseName: "Introduction to Computer Science",
    studentId: "s-1",
    studentName: "Abebe Bikila",
    title: "Binary search edge cases",
    body: "How to avoid integer overflow?",
    voteScore: 5,
    studentVote: null,
    answerCount: 1,
    createdAt: "2026-11-10T12:00:00.000Z",
  },
]

describe("CourseMaterialCatalogClient (MSW filtering & error states)", () => {
  test("filters by Course Material Type, shows loading indicator, and resets empty state", async () => {
    const user = userEvent.setup()
    const deferred = createDeferred()
    let capturedType: string | null = null

    server.use(
      http.get("*/api/course-materials", async ({ request }) => {
        capturedType = new URL(request.url).searchParams.get(
          "courseMaterialType"
        )
        await deferred.promise
        return HttpResponse.json(capturedType ? [] : INITIAL_MATERIALS)
      })
    )

    render(
      <CourseMaterialCatalogClient
        universities={SAMPLE_UNIVERSITIES}
        courses={SAMPLE_COURSES}
        initialCourseMaterials={INITIAL_MATERIALS}
      />
    )

    await user.click(screen.getByRole("button", { name: "Lecture Notes" }))

    expect(await screen.findByText("Updating…")).toBeInTheDocument()
    expect(capturedType).toBe("notes")

    deferred.resolve()

    expect(
      await screen.findByTestId("course-materials-empty-state")
    ).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /clear filters/i }))
    expect(
      await screen.findByTestId("course-material-card-cm-1")
    ).toBeInTheDocument()
  })

  test("surfaces role=alert error on HTTP 500", async () => {
    const user = userEvent.setup()
    server.use(
      http.get("*/api/course-materials", () =>
        HttpResponse.json({ error: "Server down" }, { status: 500 })
      )
    )

    render(
      <CourseMaterialCatalogClient
        universities={SAMPLE_UNIVERSITIES}
        courses={SAMPLE_COURSES}
        initialCourseMaterials={INITIAL_MATERIALS}
      />
    )

    await user.click(screen.getByRole("button", { name: "Past Exam" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /could not load course materials/i
    )
  })
})

describe("QuestionCatalogClient (MSW sorting & error states)", () => {
  test("sorts Questions via API query params and surfaces network errors", async () => {
    const user = userEvent.setup()
    const capturedSorts: Array<string | null> = []

    server.use(
      http.get("*/api/questions", ({ request }) => {
        capturedSorts.push(new URL(request.url).searchParams.get("sort"))
        return HttpResponse.json([
          {
            ...INITIAL_QUESTIONS[0]!,
            id: "q-voted",
            title: "Top Voted Question",
            voteScore: 42,
          },
        ])
      })
    )

    render(
      <QuestionCatalogClient
        universities={SAMPLE_UNIVERSITIES}
        courses={SAMPLE_COURSES}
        initialQuestions={INITIAL_QUESTIONS}
      />
    )

    await user.click(screen.getByRole("button", { name: "Most Voted" }))

    await waitFor(() => {
      expect(screen.getByText("Top Voted Question")).toBeInTheDocument()
    })
    expect(capturedSorts).toEqual(["most_voted"])

    server.use(http.get("*/api/questions", () => HttpResponse.error()))
    await user.click(screen.getByRole("button", { name: "Unanswered" }))

    expect(await screen.findByRole("alert")).toBeInTheDocument()
  })
})
