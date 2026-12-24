import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, test, vi } from "vitest"
import * as React from "react"
import { CourseCombobox } from "../../components/course-combobox.js"
import { CoursePicker } from "../../components/course-picker.js"
import { DepartmentCombobox } from "../../components/department-combobox.js"
import { UniversityCombobox } from "../../components/university-combobox.js"
import type {
  CourseSummary,
  Department,
  University,
} from "@gibiverse/shared/types"
import { createDeferred, server, setupMswServer } from "./msw-server.js"

setupMswServer()

const UNIVERSITIES: University[] = [
  { id: "uni_ac_adb", name: "Addis Ababa University" },
  { id: "uni_ac_astu", name: "Adama Science University" },
]

const DEPARTMENTS: Department[] = [
  { id: "dept_ac_cs", name: "Computer Science", universityId: "uni_ac_adb" },
  { id: "dept_ac_math", name: "Mathematics", universityId: "uni_ac_adb" },
  {
    id: "dept_ac_se",
    name: "Software Engineering",
    universityId: "uni_ac_astu",
  },
]

function courseSummary(
  id: string,
  code: string,
  name: string,
  universityId: string,
  departmentId: string,
  universityName = "Addis Ababa University",
  departmentName = "Computer Science"
): CourseSummary {
  return {
    id,
    code,
    name,
    universityId,
    universityName,
    departmentId,
    departmentName,
    materialsCount: 0,
    questionsCount: 0,
  }
}

function coursePage(items: CourseSummary[], hasMore = false) {
  return {
    items,
    page: 1,
    pageSize: 20,
    total: items.length,
    totalPages: hasMore ? 2 : 1,
    hasMore,
  }
}

beforeEach(() => {
  window.history.replaceState(null, "", "/combobox-test")
})

describe("academic comboboxes", () => {
  test("cascades University -> Department, disables Department until University is selected, and clears Department when University changes", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const departmentChanges: Array<string | null> = []

    function Harness() {
      const [universityId, setUniversityId] = React.useState<string | null>(
        null
      )
      const [departmentId, setDepartmentId] = React.useState<string | null>(
        null
      )

      return (
        <>
          <UniversityCombobox
            universities={UNIVERSITIES}
            value={universityId}
            onChange={setUniversityId}
          />
          <DepartmentCombobox
            departments={DEPARTMENTS}
            universityId={universityId}
            value={departmentId}
            onChange={(next) => {
              departmentChanges.push(next)
              setDepartmentId(next)
            }}
          />
        </>
      )
    }

    render(<Harness />)

    expect(screen.getByTestId("department-combobox-trigger")).toBeDisabled()

    await user.click(screen.getByTestId("university-combobox-trigger"))
    await user.click(
      await screen.findByTestId("university-combobox-option-uni_ac_adb")
    )

    expect(screen.getByTestId("department-combobox-trigger")).toBeEnabled()
    expect(screen.getByTestId("university-combobox")).toHaveValue(
      "Addis Ababa University"
    )

    await user.click(screen.getByTestId("department-combobox-trigger"))
    expect(
      await screen.findByTestId("department-combobox-option-dept_ac_cs")
    ).toBeInTheDocument()
    expect(
      screen.queryByTestId("department-combobox-option-dept_ac_se")
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByTestId("department-combobox-option-dept_ac_cs")
    )
    expect(screen.getByTestId("department-combobox")).toHaveValue(
      "Computer Science"
    )

    await user.click(screen.getByTestId("university-combobox-trigger"))
    await user.click(
      await screen.findByTestId("university-combobox-option-uni_ac_astu")
    )

    await waitFor(() => {
      expect(screen.getByTestId("department-combobox")).toHaveValue("")
    })
    expect(departmentChanges.at(-1)).toBeNull()

    await user.click(screen.getByTestId("department-combobox-trigger"))
    expect(
      await screen.findByTestId("department-combobox-option-dept_ac_se")
    ).toBeInTheDocument()
    expect(
      screen.queryByTestId("department-combobox-option-dept_ac_cs")
    ).not.toBeInTheDocument()
  })

  test("cascades University -> Course, disables Course until University is selected, clears the Course on University change/clear, and scopes requests", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const requests: Array<{
      universityId: string | null
      departmentId: string | null
      q: string | null
      pageSize: string | null
    }> = []
    const courseChanges: Array<string | null> = []

    server.use(
      http.get("*/api/courses", ({ request }) => {
        const params = new URL(request.url).searchParams
        const universityId = params.get("universityId")
        requests.push({
          universityId,
          departmentId: params.get("departmentId"),
          q: params.get("q"),
          pageSize: params.get("pageSize"),
        })
        if (universityId === "uni_ac_astu") {
          return HttpResponse.json(
            coursePage([
              courseSummary(
                "course_ac_se301",
                "SE301",
                "Software Architecture",
                "uni_ac_astu",
                "dept_ac_se",
                "Adama Science University",
                "Software Engineering"
              ),
            ])
          )
        }
        return HttpResponse.json(
          coursePage([
            courseSummary(
              "course_ac_cs101",
              "CS101",
              "Introduction to Computer Science",
              "uni_ac_adb",
              "dept_ac_cs"
            ),
          ])
        )
      }),
      http.get("*/api/courses/:id", ({ params }) => {
        if (params.id === "course_ac_cs101") {
          return HttpResponse.json(
            courseSummary(
              "course_ac_cs101",
              "CS101",
              "Introduction to Computer Science",
              "uni_ac_adb",
              "dept_ac_cs"
            )
          )
        }
        return HttpResponse.json({ error: "Not found" }, { status: 404 })
      })
    )

    render(
      <CoursePicker
        universities={UNIVERSITIES}
        onCourseChange={(courseId) => courseChanges.push(courseId)}
      />
    )

    expect(screen.getByTestId("course-combobox-trigger")).toBeDisabled()

    await user.click(screen.getByTestId("university-combobox-trigger"))
    await user.click(
      await screen.findByTestId("university-combobox-option-uni_ac_adb")
    )
    expect(screen.getByTestId("course-combobox-trigger")).toBeEnabled()

    await user.click(screen.getByTestId("course-combobox-trigger"))
    await waitFor(() => {
      expect(
        screen.getByTestId("course-combobox-option-course_ac_cs101")
      ).toBeInTheDocument()
    })
    await user.click(
      screen.getByTestId("course-combobox-option-course_ac_cs101")
    )
    expect(screen.getByTestId("course-combobox")).toHaveValue(
      "CS101 — Introduction to Computer Science"
    )
    expect(requests[0]).toEqual({
      universityId: "uni_ac_adb",
      departmentId: null,
      q: null,
      pageSize: "20",
    })

    await user.click(screen.getByTestId("university-combobox-trigger"))
    await user.click(
      await screen.findByTestId("university-combobox-option-uni_ac_astu")
    )

    await waitFor(() => {
      expect(screen.getByTestId("course-combobox")).toHaveValue("")
    })
    expect(courseChanges.at(-1)).toBeNull()

    await user.click(screen.getByTestId("course-combobox-trigger"))
    await waitFor(() => {
      expect(
        screen.getByTestId("course-combobox-option-course_ac_se301")
      ).toBeInTheDocument()
    })
    await user.click(
      screen.getByTestId("course-combobox-option-course_ac_se301")
    )
    expect(screen.getByTestId("course-combobox")).toHaveValue(
      "SE301 — Software Architecture"
    )
    expect(requests.at(-1)?.universityId).toBe("uni_ac_astu")

    // Clearing University disables Course and clears the selected Course.
    await user.click(screen.getByTestId("university-combobox-clear"))
    await waitFor(() => {
      expect(screen.getByTestId("course-combobox-trigger")).toBeDisabled()
    })
    expect(screen.getByTestId("course-combobox")).toHaveValue("")
    expect(courseChanges.at(-1)).toBeNull()
  })

  test("debounces Course search by 200ms and aborts stale in-flight requests", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const requests: Array<{ q: string | null; signal: AbortSignal }> = []
    const oldRequest = createDeferred()
    const newRequest = createDeferred()

    server.use(
      http.get("*/api/courses", async ({ request }) => {
        const url = new URL(request.url)
        const q = url.searchParams.get("q")
        requests.push({ q, signal: request.signal })

        if (url.searchParams.get("universityId") !== "uni_ac_debounce") {
          return HttpResponse.json(coursePage([]))
        }
        if (q === "old") {
          await oldRequest.promise
          return HttpResponse.json(coursePage([]))
        }
        if (q === "new") {
          await newRequest.promise
          return HttpResponse.json(
            coursePage([
              courseSummary(
                "course_ac_new",
                "NEW101",
                "Fresh Result",
                "uni_ac_debounce",
                "dept_ac_cs"
              ),
            ])
          )
        }
        return HttpResponse.json(coursePage([]))
      })
    )

    render(
      <CourseCombobox
        universityId="uni_ac_debounce"
        value={null}
        onChange={vi.fn()}
      />
    )

    await user.click(screen.getByTestId("course-combobox-trigger"))
    await waitFor(() => {
      expect(requests).toHaveLength(1)
    })
    expect(requests[0]?.q).toBeNull()

    const input = screen.getByTestId("course-combobox")
    fireEvent.change(input, { target: { value: "o" } })
    fireEvent.change(input, { target: { value: "ol" } })
    fireEvent.change(input, { target: { value: "old" } })
    // No request fires before the 200ms debounce window elapses.
    expect(requests).toHaveLength(1)

    await waitFor(
      () => {
        expect(requests).toHaveLength(2)
      },
      { timeout: 1000 }
    )
    expect(requests[1]?.q).toBe("old")
    expect(requests[1]?.signal.aborted).toBe(false)

    // A new query supersedes the in-flight request and aborts it.
    fireEvent.change(input, { target: { value: "new" } })
    await waitFor(() => {
      expect(requests[1]?.signal.aborted).toBe(true)
    })
    await waitFor(
      () => {
        expect(requests).toHaveLength(3)
      },
      { timeout: 1000 }
    )
    expect(requests[2]?.q).toBe("new")

    newRequest.resolve()
    expect(
      await screen.findByTestId("course-combobox-option-course_ac_new")
    ).toBeInTheDocument()
    oldRequest.resolve()
    expect(screen.queryByText("Stale Result")).not.toBeInTheDocument()
  })

  test("shows loading, truncation footer, empty state, retryable error state, and one-shot label hydration", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const loadingDeferred = createDeferred()
    let retryAttempts = 0

    server.use(
      http.get("*/api/courses", async ({ request }) => {
        const universityId = new URL(request.url).searchParams.get(
          "universityId"
        )
        if (universityId === "uni_ac_loading") {
          await loadingDeferred.promise
          return HttpResponse.json(coursePage([]))
        }
        if (universityId === "uni_ac_truncated") {
          const items = Array.from({ length: 20 }, (_, index) =>
            courseSummary(
              `course_ac_t${index}`,
              `TR${index}`,
              `Truncated ${index}`,
              "uni_ac_truncated",
              "dept_ac_cs"
            )
          )
          return HttpResponse.json(coursePage(items, true))
        }
        if (universityId === "uni_ac_retry") {
          retryAttempts += 1
          if (retryAttempts === 1) {
            return HttpResponse.json({ error: "boom" }, { status: 500 })
          }
          return HttpResponse.json(coursePage([]))
        }
        return HttpResponse.json(coursePage([]))
      }),
      http.get("*/api/courses/:id", ({ params }) => {
        if (params.id === "course_ac_hydrate") {
          return HttpResponse.json(
            courseSummary(
              "course_ac_hydrate",
              "HIST101",
              "World History",
              "uni_ac_hydrate",
              "dept_ac_cs"
            )
          )
        }
        return HttpResponse.json({ error: "Not found" }, { status: 404 })
      })
    )

    const loadingView = render(
      <CourseCombobox
        universityId="uni_ac_loading"
        value={null}
        onChange={vi.fn()}
      />
    )
    await user.click(screen.getByTestId("course-combobox-trigger"))
    expect(
      await screen.findByTestId("course-combobox-loading-message")
    ).toHaveTextContent("Loading courses…")
    loadingDeferred.resolve()
    expect(
      await screen.findByTestId("course-combobox-empty")
    ).toHaveTextContent("No courses found")
    loadingView.unmount()

    const truncatedView = render(
      <CourseCombobox
        universityId="uni_ac_truncated"
        value={null}
        onChange={vi.fn()}
      />
    )
    await user.click(screen.getByTestId("course-combobox-trigger"))
    expect(
      await screen.findByTestId("course-combobox-truncation")
    ).toHaveTextContent("Showing first 20 matches — keep typing to narrow")
    truncatedView.unmount()

    const retryView = render(
      <CourseCombobox
        universityId="uni_ac_retry"
        value={null}
        onChange={vi.fn()}
      />
    )
    await user.click(screen.getByTestId("course-combobox-trigger"))
    const error = await screen.findByTestId("course-combobox-error")
    expect(error).toHaveAttribute("role", "alert")
    expect(error).toHaveTextContent("Could not load courses.")
    await user.click(screen.getByTestId("course-combobox-retry"))
    expect(
      await screen.findByTestId("course-combobox-empty")
    ).toHaveTextContent("No courses found")
    retryView.unmount()

    let hydrationCalls = 0
    server.use(
      http.get("*/api/courses/:id", ({ params }) => {
        if (params.id === "course_ac_hydrate") {
          hydrationCalls += 1
          return HttpResponse.json(
            courseSummary(
              "course_ac_hydrate",
              "HIST101",
              "World History",
              "uni_ac_hydrate",
              "dept_ac_cs"
            )
          )
        }
        return HttpResponse.json({ error: "Not found" }, { status: 404 })
      })
    )

    const hydrateView = render(
      <CourseCombobox
        universityId="uni_ac_hydrate"
        value="course_ac_hydrate"
        onChange={vi.fn()}
      />
    )
    await waitFor(() => {
      expect(screen.getByTestId("course-combobox")).toHaveValue(
        "HIST101 — World History"
      )
    })
    expect(hydrationCalls).toBe(1)

    hydrateView.rerender(
      <CourseCombobox
        universityId="uni_ac_hydrate"
        value={null}
        onChange={vi.fn()}
      />
    )
    hydrateView.rerender(
      <CourseCombobox
        universityId="uni_ac_hydrate"
        value="course_ac_hydrate"
        onChange={vi.fn()}
      />
    )
    await waitFor(() => {
      expect(screen.getByTestId("course-combobox")).toHaveValue(
        "HIST101 — World History"
      )
    })
    expect(hydrationCalls).toBe(1)
  })
})
