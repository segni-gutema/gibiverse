import { describe, expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { SearchClient } from "../../app/search/search-client.js"
import type { SearchResponse } from "../../app/search/presentation.js"
import { setupMswServer } from "./msw-server.js"

const replaceMock = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: replaceMock,
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}))

const server = setupMswServer()

const sampleMaterial = {
  id: "mat_1",
  title: "Thermodynamics Fundamentals",
  courseMaterialType: "notes",
  academicPeriod: "2026/2027 semester 1",
  createdAt: "2026-12-01T00:00:00.000Z",
  courseId: "crs_1",
  courseCode: "PH201",
  courseName: "Physics II",
  universityId: "uni_1",
  universityName: "Test University",
  departmentId: "dept_1",
}

describe("SearchClient MSW integration", () => {
  it("renders fuzzy match notice when matchMode is fuzzy and caps counts at 100+", () => {
    const initialData: SearchResponse = {
      query: "thermodynammics",
      type: "course-materials",
      matchMode: "fuzzy",
      counts: {
        all: 105,
        courseMaterials: 101,
        questions: 4,
        courses: 0,
      },
      pagination: {
        page: 1,
        pageSize: 18,
        total: 101,
        totalPages: 6,
        hasMore: true,
        isTotalCapped: true,
      },
      courseMaterials: [sampleMaterial],
      questions: [],
      courses: [],
    }

    render(
      <SearchClient
        initialQuery="thermodynammics"
        initialType="course-materials"
        initialData={initialData}
      />
    )

    expect(screen.getByTestId("search-fuzzy-notice")).toBeInTheDocument()
    expect(screen.getByTestId("tab-all")).toHaveTextContent("100+")
    expect(screen.getByTestId("tab-course-materials")).toHaveTextContent("100+")
    expect(screen.getByTestId("tab-questions")).toHaveTextContent("4")
  })

  it("paginates to page 2 and retains tab counts when API returns counts: null", async () => {
    const user = userEvent.setup()
    replaceMock.mockClear()

    server.use(
      http.get("/api/search", ({ request }) => {
        const url = new URL(request.url)
        const page = Number(url.searchParams.get("page") ?? "1")
        return HttpResponse.json({
          query: "physics",
          type: "course-materials",
          matchMode: "fts",
          counts: null,
          pagination: {
            page,
            pageSize: 1,
            total: 2,
            totalPages: 2,
            hasMore: false,
            isTotalCapped: false,
          },
          courseMaterials: [
            {
              ...sampleMaterial,
              id: "mat_2",
              title: "Optics Notes Page 2",
            },
          ],
          questions: [],
          courses: [],
        } satisfies SearchResponse)
      })
    )

    const initialData: SearchResponse = {
      query: "physics",
      type: "course-materials",
      matchMode: "fts",
      counts: {
        all: 2,
        courseMaterials: 2,
        questions: 0,
        courses: 0,
      },
      pagination: {
        page: 1,
        pageSize: 1,
        total: 2,
        totalPages: 2,
        hasMore: true,
        isTotalCapped: false,
      },
      courseMaterials: [sampleMaterial],
      questions: [],
      courses: [],
    }

    render(
      <SearchClient
        initialQuery="physics"
        initialType="course-materials"
        initialData={initialData}
      />
    )

    await user.click(screen.getByTestId("search-pagination-next"))

    await waitFor(() => {
      expect(screen.getByText("Optics Notes Page 2")).toBeInTheDocument()
    })
    expect(replaceMock).toHaveBeenCalledWith(
      "/search?q=physics&type=course-materials&page=2",
      { scroll: false }
    )
    // Tab counts retained even though page 2 API returned counts: null
    expect(screen.getByTestId("tab-course-materials")).toHaveTextContent("2")
  })

  it("renders Courses tab two-tier toolbar with relevance sort and cascading University/Department pickers", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    replaceMock.mockClear()
    const searchRequests: Array<Record<string, string | null>> = []

    server.use(
      http.get("/api/search", ({ request }) => {
        const params = new URL(request.url).searchParams
        searchRequests.push({
          q: params.get("q"),
          type: params.get("type"),
          universityId: params.get("universityId"),
          departmentId: params.get("departmentId"),
          sort: params.get("sort"),
          page: params.get("page"),
        })
        return HttpResponse.json({
          query: "algorithms",
          type: "courses",
          matchMode: "fts",
          counts: {
            all: 1,
            courseMaterials: 0,
            questions: 0,
            courses: 1,
          },
          pagination: {
            page: 1,
            pageSize: 18,
            total: 1,
            totalPages: 1,
            hasMore: false,
            isTotalCapped: false,
          },
          courseMaterials: [],
          questions: [],
          courses: [
            {
              id: "crs_search_1",
              code: "CS301",
              name: "Algorithms",
              universityId: "search_uni_courses",
              universityName: "Addis Ababa University",
              departmentId: "search_dept_1",
              departmentName: "Computer Science",
              materialsCount: 1,
              questionsCount: 2,
            },
          ],
        } satisfies SearchResponse)
      })
    )

    const initialData: SearchResponse = {
      query: "algorithms",
      type: "courses",
      matchMode: "fts",
      counts: {
        all: 0,
        courseMaterials: 0,
        questions: 0,
        courses: 0,
      },
      pagination: null,
      courseMaterials: [],
      questions: [],
      courses: [],
    }

    render(
      <SearchClient
        initialQuery="algorithms"
        initialType="courses"
        initialData={initialData}
        universities={[
          { id: "search_uni_courses", name: "Addis Ababa University" },
        ]}
        departments={[
          {
            id: "search_dept_1",
            name: "Computer Science",
            universityId: "search_uni_courses",
          },
        ]}
      />
    )

    const sortFilters = screen.getByTestId("search-course-sort-filters")
    expect(sortFilters).toHaveTextContent("Relevance")
    expect(sortFilters).toHaveTextContent("Code A–Z")
    expect(sortFilters).toHaveTextContent("Most Materials")
    expect(sortFilters).toHaveTextContent("Most Q&A")
    expect(screen.getByTestId("reset-filters-button")).toBeInTheDocument()
    expect(screen.getByTestId("department-combobox-trigger")).toBeDisabled()

    await user.click(screen.getByTestId("university-combobox-trigger"))
    await user.click(
      await screen.findByTestId("university-combobox-option-search_uni_courses")
    )
    await waitFor(() => {
      expect(searchRequests).toHaveLength(1)
    })
    expect(searchRequests[0]).toEqual({
      q: "algorithms",
      type: "courses",
      universityId: "search_uni_courses",
      departmentId: null,
      sort: null,
      page: "1",
    })
    expect(screen.getByTestId("department-combobox-trigger")).toBeEnabled()

    await user.click(screen.getByTestId("department-combobox-trigger"))
    await user.click(
      await screen.findByTestId("department-combobox-option-search_dept_1")
    )
    await waitFor(() => {
      expect(searchRequests).toHaveLength(2)
    })
    expect(searchRequests[1]).toMatchObject({
      universityId: "search_uni_courses",
      departmentId: "search_dept_1",
    })

    await user.click(screen.getByRole("button", { name: "Most Materials" }))
    await waitFor(() => {
      expect(searchRequests).toHaveLength(3)
    })
    expect(searchRequests[2]).toMatchObject({
      sort: "materials-desc",
      departmentId: "search_dept_1",
    })
    expect(await screen.findByText("Algorithms")).toBeInTheDocument()
    expect(replaceMock).toHaveBeenLastCalledWith(
      "/search?q=algorithms&type=courses&universityId=search_uni_courses&departmentId=search_dept_1&sort=materials-desc&page=1",
      { scroll: false }
    )

    await user.click(screen.getByTestId("reset-filters-button"))
    await waitFor(() => {
      expect(searchRequests).toHaveLength(4)
    })
    expect(searchRequests[3]).toEqual({
      q: "algorithms",
      type: "courses",
      universityId: null,
      departmentId: null,
      sort: null,
      page: "1",
    })
    expect(screen.getByTestId("department-combobox-trigger")).toBeDisabled()
    expect(replaceMock).toHaveBeenLastCalledWith(
      "/search?q=algorithms&type=courses&page=1",
      { scroll: false }
    )
  })

  it("renders Questions tab standalone Unanswered toggle and sort pills", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const searchRequests: Array<Record<string, string | null>> = []

    server.use(
      http.get("*/api/search", ({ request }) => {
        const params = new URL(request.url).searchParams
        searchRequests.push({
          q: params.get("q"),
          type: params.get("type"),
          unanswered: params.get("unanswered"),
          sort: params.get("sort"),
          page: params.get("page"),
        })
        return HttpResponse.json({
          query: "algorithms",
          type: "questions",
          matchMode: "fts",
          counts: {
            all: 0,
            courseMaterials: 0,
            questions: 0,
            courses: 0,
          },
          pagination: {
            page: 1,
            pageSize: 18,
            total: 0,
            totalPages: 1,
            hasMore: false,
            isTotalCapped: false,
          },
          courseMaterials: [],
          questions: [],
          courses: [],
        } satisfies SearchResponse)
      })
    )

    const initialData: SearchResponse = {
      query: "algorithms",
      type: "questions",
      matchMode: "fts",
      counts: {
        all: 0,
        courseMaterials: 0,
        questions: 0,
        courses: 0,
      },
      pagination: null,
      courseMaterials: [],
      questions: [],
      courses: [],
    }

    render(
      <SearchClient
        initialQuery="algorithms"
        initialType="questions"
        initialData={initialData}
        universities={[
          { id: "search_uni_questions", name: "Addis Ababa University" },
        ]}
      />
    )

    expect(
      screen.getByRole("button", { name: "Relevance" })
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Newest" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Oldest" })).toBeInTheDocument()
    expect(screen.getByTestId("search-unanswered-toggle")).toHaveTextContent(
      "Unanswered"
    )
    expect(screen.getByTestId("course-combobox-trigger")).toBeDisabled()

    await user.click(screen.getByTestId("search-unanswered-toggle"))
    await waitFor(() => {
      expect(searchRequests).toHaveLength(1)
    })
    expect(searchRequests[0]).toEqual({
      q: "algorithms",
      type: "questions",
      unanswered: "true",
      sort: null,
      page: "1",
    })
    expect(replaceMock).toHaveBeenLastCalledWith(
      "/search?q=algorithms&type=questions&unanswered=true&page=1",
      { scroll: false }
    )

    await user.click(screen.getByRole("button", { name: "Oldest" }))
    await waitFor(() => {
      expect(searchRequests).toHaveLength(2)
    })
    expect(searchRequests[1]).toEqual({
      q: "algorithms",
      type: "questions",
      unanswered: "true",
      sort: "oldest",
      page: "1",
    })

    await user.click(screen.getByTestId("reset-filters-button"))
    await waitFor(() => {
      expect(searchRequests).toHaveLength(3)
    })
    expect(searchRequests[2]).toEqual({
      q: "algorithms",
      type: "questions",
      unanswered: null,
      sort: null,
      page: "1",
    })
  })

  it("renders Course Materials tab type pills and resets filters", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const searchRequests: Array<Record<string, string | null>> = []

    server.use(
      http.get("*/api/search", ({ request }) => {
        const params = new URL(request.url).searchParams
        searchRequests.push({
          q: params.get("q"),
          type: params.get("type"),
          courseMaterialType: params.get("courseMaterialType"),
        })
        return HttpResponse.json({
          query: "physics",
          type: "course-materials",
          matchMode: "fts",
          counts: {
            all: 0,
            courseMaterials: 0,
            questions: 0,
            courses: 0,
          },
          pagination: {
            page: 1,
            pageSize: 18,
            total: 0,
            totalPages: 1,
            hasMore: false,
            isTotalCapped: false,
          },
          courseMaterials: [],
          questions: [],
          courses: [],
        } satisfies SearchResponse)
      })
    )

    render(
      <SearchClient
        initialQuery="physics"
        initialType="course-materials"
        initialData={{
          query: "physics",
          type: "course-materials",
          matchMode: "fts",
          counts: {
            all: 0,
            courseMaterials: 0,
            questions: 0,
            courses: 0,
          },
          pagination: null,
          courseMaterials: [],
          questions: [],
          courses: [],
        }}
      />
    )

    expect(
      screen.getByRole("button", { name: "Lecture Notes" })
    ).toBeInTheDocument()
    expect(screen.getByTestId("course-combobox-trigger")).toBeDisabled()

    await user.click(screen.getByRole("button", { name: "Lecture Notes" }))
    await waitFor(() => {
      expect(searchRequests).toHaveLength(1)
    })
    expect(searchRequests[0]).toEqual({
      q: "physics",
      type: "course-materials",
      courseMaterialType: "notes",
    })
    expect(replaceMock).toHaveBeenLastCalledWith(
      "/search?q=physics&type=course-materials&courseMaterialType=notes&page=1",
      { scroll: false }
    )

    await user.click(screen.getByTestId("reset-filters-button"))
    await waitFor(() => {
      expect(searchRequests).toHaveLength(2)
    })
    expect(searchRequests[1]).toEqual({
      q: "physics",
      type: "course-materials",
      courseMaterialType: null,
    })
  })

  it("resets tab-specific filters to ?q=...&type=<tab>&page=1 when switching tabs", async () => {
    const user = userEvent.setup()
    replaceMock.mockClear()

    server.use(
      http.get("/api/search", () =>
        HttpResponse.json({
          query: "calculus",
          type: "questions",
          matchMode: "fts",
          counts: {
            all: 1,
            courseMaterials: 1,
            questions: 0,
            courses: 0,
          },
          pagination: {
            page: 1,
            pageSize: 20,
            total: 0,
            totalPages: 1,
            hasMore: false,
            isTotalCapped: false,
          },
          courseMaterials: [],
          questions: [],
          courses: [],
        } satisfies SearchResponse)
      )
    )

    const initialData: SearchResponse = {
      query: "calculus",
      type: "course-materials",
      matchMode: "fts",
      counts: {
        all: 1,
        courseMaterials: 1,
        questions: 0,
        courses: 0,
      },
      pagination: {
        page: 1,
        pageSize: 18,
        total: 1,
        totalPages: 1,
        hasMore: false,
        isTotalCapped: false,
      },
      courseMaterials: [sampleMaterial],
      questions: [],
      courses: [],
    }

    render(
      <SearchClient
        initialQuery="calculus"
        initialType="course-materials"
        initialData={initialData}
        initialFilters={{
          courseMaterialType: "notes",
          universityId: "uni_1",
          page: 1,
        }}
      />
    )

    await user.click(screen.getByTestId("tab-questions"))

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith(
        "/search?q=calculus&type=questions&page=1",
        { scroll: false }
      )
    })
  })
})
