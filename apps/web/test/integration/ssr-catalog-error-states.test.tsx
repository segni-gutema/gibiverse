import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"
import type { Course, Department, University } from "@gibiverse/shared/types"

const mockUniversitiesGet = vi.fn()
const mockDepartmentsGet = vi.fn()
const mockCoursesGet = vi.fn()
const mockCourseMaterialsGet = vi.fn()
const mockQuestionsGet = vi.fn()
const mockSearchGet = vi.fn()
const mockGetServerClient = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => "/search",
  useSearchParams: () => new URLSearchParams(),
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

vi.mock("@/components/upload-course-material-button", () => ({
  UploadCourseMaterialButton: () => <button type="button">Upload</button>,
}))

vi.mock("@/components/ask-question-button", () => ({
  AskQuestionButton: () => <button type="button">Ask Question</button>,
}))

import CourseMaterialsPage from "../../app/course-materials/page.js"
import QuestionsPage from "../../app/questions/page.js"
import CoursesPage from "../../app/courses/page.js"
import SearchPage from "../../app/search/page.js"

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

const sampleCoursesPage = {
  items: sampleCourses,
  page: 1,
  pageSize: 18,
  total: 1,
  totalPages: 1,
  hasMore: false,
}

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
      search: { $get: mockSearchGet },
    },
  })
  mockUniversitiesGet.mockResolvedValue(jsonResponse(sampleUniversities))
  mockDepartmentsGet.mockResolvedValue(jsonResponse(sampleDepartments))
  mockCoursesGet.mockResolvedValue(jsonResponse(sampleCoursesPage))
  mockCourseMaterialsGet.mockResolvedValue(
    jsonResponse({ items: [], nextCursor: null, hasMore: false })
  )
  mockQuestionsGet.mockResolvedValue(
    jsonResponse({ items: [], nextCursor: null, hasMore: false })
  )
  mockSearchGet.mockResolvedValue(
    jsonResponse({
      query: "algorithms",
      type: "all",
      counts: { all: 0, courseMaterials: 0, questions: 0, courses: 0 },
      courseMaterials: [],
      questions: [],
      courses: [],
    })
  )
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

  test("CourseMaterialsPage renders empty state when API returns empty keyset page", async () => {
    mockCourseMaterialsGet.mockResolvedValue(
      jsonResponse({ items: [], nextCursor: null, hasMore: false })
    )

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

  test("QuestionsPage renders empty state when API returns empty keyset page", async () => {
    mockQuestionsGet.mockResolvedValue(
      jsonResponse({ items: [], nextCursor: null, hasMore: false })
    )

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

  test("CoursesPage renders empty state when API returns an empty offset page", async () => {
    mockCoursesGet.mockResolvedValue(
      jsonResponse({
        items: [],
        page: 1,
        pageSize: 18,
        total: 0,
        totalPages: 1,
        hasMore: false,
      })
    )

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

  test("SearchPage renders error state on non-OK HTTP response when query is present", async () => {
    mockSearchGet.mockResolvedValue(
      jsonResponse({ error: "search down" }, { status: 500 })
    )

    render(
      await SearchPage({
        searchParams: Promise.resolve({ q: "algorithms" }),
      })
    )

    const alert = screen.getByRole("alert")
    expect(alert).toHaveTextContent(/could not load search results/i)
    expect(screen.getByRole("button", { name: /try again/i })).toHaveAttribute(
      "href",
      "/search?q=algorithms"
    )
    expect(screen.queryByTestId("search-empty-state")).not.toBeInTheDocument()
  })

  test("SearchPage renders error state on network failure when query is present", async () => {
    mockSearchGet.mockRejectedValue(new Error("ECONNREFUSED"))

    render(
      await SearchPage({
        searchParams: Promise.resolve({ q: "algorithms" }),
      })
    )

    const alert = screen.getByRole("alert")
    expect(alert).toHaveTextContent(/could not load search results/i)
    expect(screen.queryByTestId("search-empty-state")).not.toBeInTheDocument()
  })

  test("CourseMaterialsPage SSR-preloads only universities and the keyset materials page", async () => {
    render(await CourseMaterialsPage())

    expect(mockUniversitiesGet).toHaveBeenCalledTimes(1)
    expect(mockCourseMaterialsGet).toHaveBeenCalledTimes(1)
    expect(mockDepartmentsGet).not.toHaveBeenCalled()
    expect(mockCoursesGet).not.toHaveBeenCalled()
  })

  test("QuestionsPage SSR-preloads only universities and the keyset questions page", async () => {
    render(await QuestionsPage())

    expect(mockUniversitiesGet).toHaveBeenCalledTimes(1)
    expect(mockQuestionsGet).toHaveBeenCalledTimes(1)
    expect(mockDepartmentsGet).not.toHaveBeenCalled()
    expect(mockCoursesGet).not.toHaveBeenCalled()
  })

  test("CoursesPage SSR-preloads filter options and the bounded offset courses page", async () => {
    render(await CoursesPage())

    expect(mockUniversitiesGet).toHaveBeenCalledTimes(1)
    expect(mockDepartmentsGet).toHaveBeenCalledTimes(1)
    expect(mockCoursesGet).toHaveBeenCalledTimes(1)
    expect(mockCoursesGet.mock.calls[0]?.[0]).toMatchObject({
      query: {
        page: "1",
        pageSize: "18",
        sort: "code-asc",
      },
    })
  })

  test("SearchPage SSR-preloads only universities and departments, never a full course list", async () => {
    render(
      await SearchPage({
        searchParams: Promise.resolve({ q: "algorithms" }),
      })
    )

    expect(mockUniversitiesGet).toHaveBeenCalledTimes(1)
    expect(mockDepartmentsGet).toHaveBeenCalledTimes(1)
    expect(mockCoursesGet).not.toHaveBeenCalled()
    expect(mockSearchGet).toHaveBeenCalledTimes(1)
  })

  test("SearchPage renders empty state when query returns zero matches", async () => {
    render(
      await SearchPage({
        searchParams: Promise.resolve({ q: "algorithms" }),
      })
    )

    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(screen.getByTestId("search-empty-state")).toBeInTheDocument()
  })
})
