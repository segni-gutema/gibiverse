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
