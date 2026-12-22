import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, test } from "vitest"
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

const PAGE_2_MATERIAL: CatalogCourseMaterial = {
  ...INITIAL_MATERIALS[0]!,
  id: "cm-2",
  title: "CS101 Final Notes",
  courseMaterialType: "notes",
  createdAt: "2026-11-09T12:00:00.000Z",
}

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
    answerCount: 1,
    createdAt: "2026-11-10T12:00:00.000Z",
  },
]

const PAGE_2_QUESTION: CatalogQuestion = {
  ...INITIAL_QUESTIONS[0]!,
  id: "q-2",
  title: "Older unanswered question",
  answerCount: 0,
  createdAt: "2026-11-08T12:00:00.000Z",
}

beforeEach(() => {
  window.history.replaceState(null, "", "/catalog-test")
})

describe("CourseMaterialCatalogClient (MSW keyset pagination, filtering & URL sync)", () => {
  test("filters by Course Material Type, shows loading indicator, syncs URL, and resets empty state", async () => {
    const user = userEvent.setup()
    const deferred = createDeferred()
    let capturedType: string | null = null

    server.use(
      http.get("*/api/course-materials", async ({ request }) => {
        capturedType = new URL(request.url).searchParams.get(
          "courseMaterialType"
        )
        await deferred.promise
        return HttpResponse.json({
          items: capturedType ? [] : INITIAL_MATERIALS,
          nextCursor: null,
          hasMore: false,
        })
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
    expect(window.location.search).toBe("?courseMaterialType=notes")

    deferred.resolve()

    expect(
      await screen.findByTestId("course-materials-empty-state")
    ).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /clear filters/i }))
    expect(
      await screen.findByTestId("course-material-card-cm-1")
    ).toBeInTheDocument()
    expect(window.location.search).toBe("")
  })

  test("appends next keyset page via Load more without writing ?cursor= into the URL", async () => {
    const user = userEvent.setup()
    const capturedCursors: Array<string | null> = []

    server.use(
      http.get("*/api/course-materials", ({ request }) => {
        capturedCursors.push(new URL(request.url).searchParams.get("cursor"))
        return HttpResponse.json({
          items: [PAGE_2_MATERIAL],
          nextCursor: null,
          hasMore: false,
        })
      })
    )

    render(
      <CourseMaterialCatalogClient
        universities={SAMPLE_UNIVERSITIES}
        courses={SAMPLE_COURSES}
        initialCourseMaterials={INITIAL_MATERIALS}
        initialNextCursor="cursor-page-2"
        initialHasMore={true}
      />
    )

    await user.click(screen.getByTestId("course-materials-load-more"))

    expect(
      await screen.findByTestId("course-material-card-cm-2")
    ).toBeInTheDocument()
    expect(screen.getByTestId("course-material-card-cm-1")).toBeInTheDocument()
    expect(
      screen.queryByTestId("course-materials-load-more")
    ).not.toBeInTheDocument()
    expect(capturedCursors).toEqual(["cursor-page-2"])
    expect(window.location.search).not.toContain("cursor")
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

describe("QuestionCatalogClient (MSW keyset pagination, unanswered toggle & error states)", () => {
  test("toggles Unanswered filter, switches sort to Oldest, syncs URL, and surfaces network errors", async () => {
    const user = userEvent.setup()
    const capturedQueries: Array<{
      sort: string | null
      unanswered: string | null
    }> = []

    server.use(
      http.get("*/api/questions", ({ request }) => {
        const sp = new URL(request.url).searchParams
        capturedQueries.push({
          sort: sp.get("sort"),
          unanswered: sp.get("unanswered"),
        })
        return HttpResponse.json({
          items: [PAGE_2_QUESTION],
          nextCursor: null,
          hasMore: false,
        })
      })
    )

    render(
      <QuestionCatalogClient
        universities={SAMPLE_UNIVERSITIES}
        courses={SAMPLE_COURSES}
        initialQuestions={INITIAL_QUESTIONS}
      />
    )

    await user.click(screen.getByTestId("question-unanswered-toggle"))

    await waitFor(() => {
      expect(screen.getByText("Older unanswered question")).toBeInTheDocument()
    })
    expect(capturedQueries[0]).toEqual({
      sort: "newest",
      unanswered: "true",
    })
    expect(window.location.search).toBe("?unanswered=true")

    await user.click(screen.getByRole("button", { name: "Oldest" }))
    await waitFor(() => {
      expect(capturedQueries[1]).toEqual({
        sort: "oldest",
        unanswered: "true",
      })
    })
    expect(window.location.search).toBe("?unanswered=true&sort=oldest")

    server.use(http.get("*/api/questions", () => HttpResponse.error()))
    await user.click(screen.getByRole("button", { name: "Newest" }))

    expect(await screen.findByRole("alert")).toBeInTheDocument()
  })

  test("appends next keyset page of Questions without writing ?cursor= into the URL", async () => {
    const user = userEvent.setup()
    const capturedCursors: Array<string | null> = []

    server.use(
      http.get("*/api/questions", ({ request }) => {
        capturedCursors.push(new URL(request.url).searchParams.get("cursor"))
        return HttpResponse.json({
          items: [PAGE_2_QUESTION],
          nextCursor: null,
          hasMore: false,
        })
      })
    )

    render(
      <QuestionCatalogClient
        universities={SAMPLE_UNIVERSITIES}
        courses={SAMPLE_COURSES}
        initialQuestions={INITIAL_QUESTIONS}
        initialNextCursor="q-cursor-2"
        initialHasMore={true}
      />
    )

    await user.click(screen.getByTestId("questions-load-more"))

    expect(
      await screen.findByText("Older unanswered question")
    ).toBeInTheDocument()
    expect(screen.getByText("Binary search edge cases")).toBeInTheDocument()
    expect(screen.queryByTestId("questions-load-more")).not.toBeInTheDocument()
    expect(capturedCursors).toEqual(["q-cursor-2"])
    expect(window.location.search).not.toContain("cursor")
  })
})
