import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { CourseDirectoryClient } from "../../app/courses/course-directory-client.js"
import type {
  CourseSummary,
  Department,
  University,
} from "@gibiverse/shared/types"

const pushMock = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}))

const UNIVERSITIES: University[] = [
  { id: "uni_dir_aau", name: "Addis Ababa University" },
  { id: "uni_dir_astu", name: "Adama Science University" },
]

const DEPARTMENTS: Department[] = [
  { id: "dept_dir_cs", name: "Computer Science", universityId: "uni_dir_aau" },
  {
    id: "dept_dir_se",
    name: "Software Engineering",
    universityId: "uni_dir_astu",
  },
]

const COURSE: CourseSummary = {
  id: "course_dir_cs101",
  code: "CS101",
  name: "Introduction to Computer Science",
  universityId: "uni_dir_aau",
  universityName: "Addis Ababa University",
  departmentId: "dept_dir_cs",
  departmentName: "Computer Science",
  materialsCount: 4,
  questionsCount: 1,
}

const BASE_FILTERS = {
  q: "",
  universityId: null,
  departmentId: null,
  sort: "code-asc" as const,
  page: 1,
}

beforeEach(() => {
  pushMock.mockReset()
})

describe("CourseDirectoryClient two-tier toolbar and offset pagination", () => {
  test("navigates offset pages and toggles sort pills with Reset always visible", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })

    render(
      <CourseDirectoryClient
        universities={UNIVERSITIES}
        departments={DEPARTMENTS}
        initialFilters={BASE_FILTERS}
        initialPage={{
          items: [COURSE],
          page: 2,
          pageSize: 18,
          total: 40,
          totalPages: 3,
          hasMore: true,
        }}
      />
    )

    expect(screen.getByTestId("reset-filters-button")).toBeInTheDocument()
    expect(screen.getByTestId("sort-select")).not.toHaveTextContent("Relevance")
    expect(screen.getByTestId("courses-pagination")).toBeInTheDocument()

    await user.click(screen.getByTestId("courses-pagination-page-3"))
    expect(pushMock).toHaveBeenLastCalledWith("/courses?page=3", {
      scroll: false,
    })

    await user.click(screen.getByTestId("courses-pagination-prev"))
    expect(pushMock).toHaveBeenLastCalledWith("/courses", { scroll: false })

    fireEvent.change(screen.getByTestId("course-search-input"), {
      target: { value: "data structures" },
    })
    await waitFor(() => {
      expect(pushMock).toHaveBeenLastCalledWith(
        "/courses?q=data+structures&sort=relevance",
        { scroll: false }
      )
    })

    await user.click(screen.getByRole("button", { name: "Most Materials" }))
    expect(pushMock).toHaveBeenLastCalledWith(
      "/courses?q=data+structures&sort=materials-desc",
      { scroll: false }
    )
  })

  test("cascades University -> Department and clears Department when University changes", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })

    render(
      <CourseDirectoryClient
        universities={UNIVERSITIES}
        departments={DEPARTMENTS}
        initialFilters={BASE_FILTERS}
        initialPage={{
          items: [COURSE],
          page: 1,
          pageSize: 18,
          total: 1,
          totalPages: 1,
          hasMore: false,
        }}
      />
    )

    expect(screen.getByTestId("department-combobox-trigger")).toBeDisabled()

    await user.click(screen.getByTestId("university-combobox-trigger"))
    await user.click(
      await screen.findByTestId("university-combobox-option-uni_dir_aau")
    )
    expect(pushMock).toHaveBeenLastCalledWith(
      "/courses?universityId=uni_dir_aau",
      { scroll: false }
    )
    expect(screen.getByTestId("department-combobox-trigger")).toBeEnabled()

    await user.click(screen.getByTestId("department-combobox-trigger"))
    await user.click(
      await screen.findByTestId("department-combobox-option-dept_dir_cs")
    )
    expect(pushMock).toHaveBeenLastCalledWith(
      "/courses?universityId=uni_dir_aau&departmentId=dept_dir_cs",
      { scroll: false }
    )

    await user.click(screen.getByTestId("university-combobox-trigger"))
    await user.click(
      await screen.findByTestId("university-combobox-option-uni_dir_astu")
    )
    expect(pushMock).toHaveBeenLastCalledWith(
      "/courses?universityId=uni_dir_astu",
      { scroll: false }
    )
    await waitFor(() => {
      expect(screen.getByTestId("department-combobox")).toHaveValue("")
    })
  })

  test("shows Relevance when search is active and returns to Code A–Z when cleared", async () => {
    render(
      <CourseDirectoryClient
        universities={UNIVERSITIES}
        departments={DEPARTMENTS}
        initialFilters={{ ...BASE_FILTERS, q: "algorithms", sort: "relevance" }}
        initialPage={{
          items: [COURSE],
          page: 1,
          pageSize: 18,
          total: 1,
          totalPages: 1,
          hasMore: false,
        }}
      />
    )

    expect(screen.getByTestId("sort-select")).toHaveTextContent("Relevance")
    expect(screen.getByTestId("reset-filters-button")).toBeInTheDocument()

    fireEvent.change(screen.getByTestId("course-search-input"), {
      target: { value: "" },
    })
    await waitFor(() => {
      expect(pushMock).toHaveBeenLastCalledWith("/courses", { scroll: false })
    })
  })
})
