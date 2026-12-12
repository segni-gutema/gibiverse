import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"
import type { Course, Department, University } from "@gibiverse/shared/types"

const mockUniversitiesGet = vi.fn()
const mockDepartmentsGet = vi.fn()
const mockCoursesGet = vi.fn()
const mockCourseMaterialsGet = vi.fn()
const mockQuestionsGet = vi.fn()
const mockGetServerClient = vi.fn()

vi.mock("@/lib/server-api-client", () => ({
  getServerClient: () => mockGetServerClient(),
}))

vi.mock("@/components/upload-course-material-button", () => ({
  UploadCourseMaterialButton: () => <button type="button">Upload</button>,
}))

vi.mock("@/components/ask-question-button", () => ({
  AskQuestionButton: () => <button type="button">Ask Question</button>,
}))

import CourseMaterialsPage from "../../app/course-materials/page.js"
import QuestionsPage from "../../app/questions/page.js"
import CoursesPage from "../../app/courses/page.js"

const sampleUniversities: University[] = [
  { id: "u-aau", name: "Addis Ababa University" },
]
const sampleDepartments: Department[] = [
  { id: "d-cs", name: "Computer Science", universityId: "u-aau" },
]
const sampleCourses: Course[] = [
  {
    id: "c-cs201",
    code: "CS201",
    name: "Data Structures",
    universityId: "u-aau",
    departmentId: "d-cs",
  },
]

function jsonResponse(body: unknown, init?: { status?: number }) {
  const status = init?.status ?? 200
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
      departments: { $get: mockDepartmentsGet },
      courses: { $get: mockCoursesGet },
      "course-materials": { $get: mockCourseMaterialsGet },
      questions: { $get: mockQuestionsGet },
    },
  })
  mockUniversitiesGet.mockResolvedValue(jsonResponse(sampleUniversities))
  mockDepartmentsGet.mockResolvedValue(jsonResponse(sampleDepartments))
  mockCoursesGet.mockResolvedValue(jsonResponse(sampleCourses))
  mockCourseMaterialsGet.mockResolvedValue(jsonResponse([]))
  mockQuestionsGet.mockResolvedValue(jsonResponse([]))
})

describe("SSR catalog pages distinguish API failures from empty catalogs", () => {
  test("CourseMaterialsPage renders error state on non-OK HTTP response", async () => {
    mockCourseMaterialsGet.mockResolvedValue(
      jsonResponse({ error: "boom" }, { status: 500 })
    )

    render(await CourseMaterialsPage())

    const alert = screen.getByRole("alert")
    expect(alert).toHaveTextContent(/could not load course materials/i)
    expect(screen.getByRole("button", { name: /try again/i })).toHaveAttribute(
      "href",
      "/course-materials"
    )
    expect(
      screen.queryByTestId("course-materials-empty-state")
    ).not.toBeInTheDocument()
  })

  test("CourseMaterialsPage renders error state on network failure", async () => {
    mockCourseMaterialsGet.mockRejectedValue(new Error("ECONNREFUSED"))

    render(await CourseMaterialsPage())

    const alert = screen.getByRole("alert")
    expect(alert).toHaveTextContent(/could not load course materials/i)
    expect(
      screen.queryByTestId("course-materials-empty-state")
    ).not.toBeInTheDocument()
  })

  test("CourseMaterialsPage renders empty state when API returns []", async () => {
    mockCourseMaterialsGet.mockResolvedValue(jsonResponse([]))

    render(await CourseMaterialsPage())

    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(
      screen.getByTestId("course-materials-empty-state")
    ).toBeInTheDocument()
  })

  test("QuestionsPage renders error state on non-OK HTTP response", async () => {
    mockQuestionsGet.mockResolvedValue(
      jsonResponse({ error: "boom" }, { status: 503 })
    )

    render(await QuestionsPage())

    const alert = screen.getByRole("alert")
    expect(alert).toHaveTextContent(/could not load questions/i)
    expect(screen.getByRole("button", { name: /try again/i })).toHaveAttribute(
      "href",
      "/questions"
    )
    expect(
      screen.queryByTestId("questions-empty-state")
    ).not.toBeInTheDocument()
  })

  test("QuestionsPage renders error state on network failure", async () => {
    mockQuestionsGet.mockRejectedValue(new Error("fetch failed"))

    render(await QuestionsPage())

    const alert = screen.getByRole("alert")
    expect(alert).toHaveTextContent(/could not load questions/i)
    expect(
      screen.queryByTestId("questions-empty-state")
    ).not.toBeInTheDocument()
  })

  test("QuestionsPage renders empty state when API returns []", async () => {
    mockQuestionsGet.mockResolvedValue(jsonResponse([]))

    render(await QuestionsPage())

    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(screen.getByTestId("questions-empty-state")).toBeInTheDocument()
  })

  test("CoursesPage renders error state on non-OK HTTP response", async () => {
    mockCoursesGet.mockResolvedValue(
      jsonResponse({ error: "boom" }, { status: 500 })
    )

    render(await CoursesPage())

    const alert = screen.getByRole("alert")
    expect(alert).toHaveTextContent(/could not load courses/i)
    expect(screen.getByRole("button", { name: /try again/i })).toHaveAttribute(
      "href",
      "/courses"
    )
    expect(screen.queryByText(/no courses available/i)).not.toBeInTheDocument()
  })

  test("CoursesPage renders error state on network failure", async () => {
    mockCoursesGet.mockRejectedValue(new Error("socket hang up"))

    render(await CoursesPage())

    const alert = screen.getByRole("alert")
    expect(alert).toHaveTextContent(/could not load courses/i)
    expect(screen.queryByText(/no courses available/i)).not.toBeInTheDocument()
  })

  test("CoursesPage renders empty state when API returns []", async () => {
    mockCoursesGet.mockResolvedValue(jsonResponse([]))

    render(await CoursesPage())

    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(screen.getByText(/no courses available/i)).toBeInTheDocument()
  })

  test("CoursesPage still renders Courses when a supporting list request fails", async () => {
    mockDepartmentsGet.mockRejectedValue(new Error("department endpoint down"))

    render(await CoursesPage())

    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(screen.getByText("Data Structures")).toBeInTheDocument()
  })
})
