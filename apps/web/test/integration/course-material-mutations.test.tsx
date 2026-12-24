import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, test, vi } from "vitest"
import CourseMaterialDetailPage from "../../app/course-materials/[id]/page.js"
import { CourseMaterialActions } from "../../components/course-material-actions.js"
import {
  CourseMaterialEditDialog,
  type EditableCourseMaterial,
} from "../../components/course-material-edit-dialog.js"
import { SAMPLE_COURSES, SAMPLE_UNIVERSITIES } from "../fixtures.js"
import { server, setupMswServer } from "./msw-server.js"

const routerMock = {
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  back: vi.fn(),
  forward: vi.fn(),
  prefetch: vi.fn(),
}

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND")
  },
}))

const sessionState = vi.hoisted(() => ({
  userId: "student-author-1" as string | null,
}))

vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({
    data: sessionState.userId
      ? {
          user: {
            id: sessionState.userId,
            name: "Abebe Bikila",
            email: "abebe@aau.edu.et",
          },
        }
      : null,
    isPending: false,
  }),
}))

setupMswServer()

const AUTHOR_ID = "student-author-1"
const CURRENT_YEAR = new Date().getFullYear()
const NEXT_PERIOD = `${CURRENT_YEAR}/${CURRENT_YEAR + 1} semester 2`
const NEXT_PERIOD_LABEL = `${CURRENT_YEAR}/${CURRENT_YEAR + 1} Semester 2`

const MATERIAL: EditableCourseMaterial = {
  id: "cm-edit-1",
  title: "CS201 Midterm",
  courseMaterialType: "exam",
  academicPeriod: `${CURRENT_YEAR}/${CURRENT_YEAR + 1} semester 1`,
  courseId: "course_cs201",
  universityId: "uni_aau",
  fileName: "midterm.pdf",
}

const AUTHOR_MATERIAL = {
  ...MATERIAL,
  studentId: AUTHOR_ID,
}

function registerAcademicOptionHandlers() {
  let universityRequests = 0
  let courseRequests = 0

  server.use(
    http.get("*/api/universities", () => {
      universityRequests += 1
      return HttpResponse.json(SAMPLE_UNIVERSITIES)
    }),
    http.get("*/api/courses", () => {
      courseRequests += 1
      return HttpResponse.json({
        items: SAMPLE_COURSES,
        page: 1,
        pageSize: 20,
        total: SAMPLE_COURSES.length,
        totalPages: 1,
        hasMore: false,
      })
    }),
    http.get("*/api/courses/:id", ({ params }) => {
      const match = SAMPLE_COURSES.find((course) => course.id === params.id)
      if (!match) {
        return HttpResponse.json({ error: "Not found" }, { status: 404 })
      }
      return HttpResponse.json({
        ...match,
        universityName: "Addis Ababa University",
        departmentName: "Computer Science",
        materialsCount: 0,
        questionsCount: 0,
      })
    })
  )

  return {
    getUniversityRequests: () => universityRequests,
    getCourseRequests: () => courseRequests,
  }
}

function findOption(text: string): HTMLElement | null {
  const items = Array.from(
    document.querySelectorAll<HTMLElement>("[data-slot='select-item']")
  )
  return items.find((item) => item.textContent?.includes(text) ?? false) ?? null
}

async function selectOption(
  user: ReturnType<typeof userEvent.setup>,
  trigger: HTMLElement,
  optionText: string
) {
  await user.click(trigger)
  const option = await waitFor(() => {
    const match = findOption(optionText)
    if (!match) throw new Error(`Option "${optionText}" not found`)
    return match
  })
  await user.click(option)
}

beforeEach(() => {
  routerMock.push.mockReset()
  routerMock.replace.mockReset()
  routerMock.refresh.mockReset()
  sessionState.userId = AUTHOR_ID
})

describe("Course Material author-only actions visibility", () => {
  test("shows Edit and Delete only when the signed-in Student is the author", () => {
    sessionState.userId = "other-student"
    const view = render(
      <CourseMaterialActions courseMaterial={AUTHOR_MATERIAL} />
    )
    expect(
      screen.queryByTestId("course-material-author-actions")
    ).not.toBeInTheDocument()

    sessionState.userId = null
    view.rerender(<CourseMaterialActions courseMaterial={AUTHOR_MATERIAL} />)
    expect(
      screen.queryByTestId("course-material-author-actions")
    ).not.toBeInTheDocument()

    sessionState.userId = AUTHOR_ID
    view.rerender(<CourseMaterialActions courseMaterial={AUTHOR_MATERIAL} />)
    expect(
      screen.getByTestId("course-material-author-actions")
    ).toBeInTheDocument()
    expect(screen.getByTestId("edit-course-material-button")).toHaveTextContent(
      "Edit"
    )
    expect(
      screen.getByTestId("delete-course-material-button")
    ).toHaveTextContent("Delete")
  })
})

describe("Course Material edit dialog (MSW PATCH flow)", () => {
  test("author edits metadata through Edit dialog without replacing the file", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0, delay: null })
    const options = registerAcademicOptionHandlers()
    let patchRequest: { url: string; method: string; body: unknown } | null =
      null

    server.use(
      http.patch("*/api/course-materials/:id", async ({ request }) => {
        patchRequest = {
          url: request.url,
          method: request.method,
          body: await request.json(),
        }
        return HttpResponse.json({
          ...MATERIAL,
          ...(patchRequest.body as Record<string, unknown>),
          editedAt: "2026-12-23T12:00:00.000Z",
        })
      })
    )

    render(<CourseMaterialActions courseMaterial={AUTHOR_MATERIAL} />)

    expect(options.getUniversityRequests()).toBe(0)
    expect(options.getCourseRequests()).toBe(0)

    await user.click(screen.getByTestId("edit-course-material-button"))

    const dialog = await screen.findByRole("dialog")
    expect(
      screen.getByRole("heading", { name: "Edit Course Material" })
    ).toBeInTheDocument()
    expect(dialog).toHaveTextContent(/uploaded file cannot be replaced/i)
    expect(dialog).toHaveTextContent(/Delete this Course Material/i)

    await waitFor(() => {
      expect(options.getUniversityRequests()).toBe(1)
      expect(
        screen.getByTestId("university-combobox-trigger")
      ).not.toBeDisabled()
    })
    expect(options.getCourseRequests()).toBe(0)
    expect(dialog).toHaveTextContent(MATERIAL.fileName)
    expect(dialog).toHaveTextContent(/cannot be replaced/i)

    const titleInput = screen.getByLabelText(/^Title$/i)
    await user.clear(titleInput)
    await user.type(titleInput, "  Updated Midterm  ")

    await selectOption(
      user,
      screen.getByTestId("edit-course-material-type-trigger"),
      "Lecture Notes"
    )
    await selectOption(
      user,
      screen.getByTestId("edit-academic-period-trigger"),
      NEXT_PERIOD_LABEL
    )

    await user.click(screen.getByTestId("course-combobox-trigger"))
    await waitFor(() => {
      expect(options.getCourseRequests()).toBe(1)
    })
    await user.click(
      await screen.findByTestId("course-combobox-option-course_math101")
    )
    expect(screen.getByTestId("course-combobox")).toHaveValue(
      "MATH101 — Calculus I"
    )

    await user.click(screen.getByRole("button", { name: "Save Changes" }))

    await waitFor(() => {
      expect(routerMock.refresh).toHaveBeenCalledTimes(1)
    })
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(patchRequest).not.toBeNull()
    expect(patchRequest!.url).toMatch(/\/api\/course-materials\/cm-edit-1$/)
    expect(patchRequest!.method).toBe("PATCH")
    expect(patchRequest!.body).toEqual({
      title: "Updated Midterm",
      courseMaterialType: "notes",
      academicPeriod: NEXT_PERIOD,
      courseId: "course_math101",
    })
    expect(patchRequest!.body).not.toHaveProperty("fileName")
    expect(patchRequest!.body).not.toHaveProperty("mimeType")
    expect(patchRequest!.body).not.toHaveProperty("fileSize")
  })

  test("shows options load failure with Retry recovery", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0, delay: null })
    let universityAttempts = 0

    server.use(
      http.get("*/api/universities", () => {
        universityAttempts += 1
        if (universityAttempts === 1) {
          return HttpResponse.json(
            { error: "Universities unavailable" },
            { status: 500 }
          )
        }
        return HttpResponse.json(SAMPLE_UNIVERSITIES)
      }),
      http.get("*/api/courses", () =>
        HttpResponse.json({
          items: SAMPLE_COURSES,
          page: 1,
          pageSize: 20,
          total: SAMPLE_COURSES.length,
          totalPages: 1,
          hasMore: false,
        })
      ),
      http.get("*/api/courses/:id", ({ params }) => {
        const match = SAMPLE_COURSES.find((course) => course.id === params.id)
        return match
          ? HttpResponse.json({
              ...match,
              universityName: "Addis Ababa University",
              departmentName: "Computer Science",
              materialsCount: 0,
              questionsCount: 0,
            })
          : HttpResponse.json({ error: "Not found" }, { status: 404 })
      })
    )

    render(
      <CourseMaterialEditDialog
        open
        onOpenChange={vi.fn()}
        courseMaterial={MATERIAL}
      />
    )

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("Could not load universities.")

    await user.click(screen.getByRole("button", { name: "Retry" }))

    await waitFor(() => {
      expect(universityAttempts).toBe(2)
      expect(
        screen.getByTestId("university-combobox-trigger")
      ).not.toBeDisabled()
    })
    expect(
      screen.queryByText("Could not load universities.")
    ).not.toBeInTheDocument()
  })

  test("surfaces PATCH errors while keeping the dialog open", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0, delay: null })
    const onOpenChange = vi.fn()
    registerAcademicOptionHandlers()

    server.use(
      http.patch("*/api/course-materials/:id", () =>
        HttpResponse.json(
          { error: "Only the author can modify this course material" },
          { status: 403 }
        )
      )
    )

    render(
      <CourseMaterialEditDialog
        open
        onOpenChange={onOpenChange}
        courseMaterial={MATERIAL}
      />
    )

    await waitFor(() => {
      expect(
        screen.getByTestId("university-combobox-trigger")
      ).not.toBeDisabled()
    })

    await user.click(screen.getByRole("button", { name: "Save Changes" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only the author can modify this course material"
    )
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
    expect(routerMock.refresh).not.toHaveBeenCalled()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Save Changes" })
    ).not.toBeDisabled()
  })
})

describe("Course Material delete dialog (MSW DELETE flow)", () => {
  test("confirms before deleting, navigates to the catalog, and refreshes", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0, delay: null })
    const confirmSpy = vi.fn()
    vi.stubGlobal("confirm", confirmSpy)
    let deleteRequest: { url: string; method: string } | null = null

    server.use(
      http.delete("*/api/course-materials/:id", ({ request }) => {
        deleteRequest = {
          url: request.url,
          method: request.method,
        }
        return new HttpResponse(null, { status: 204 })
      })
    )

    render(<CourseMaterialActions courseMaterial={AUTHOR_MATERIAL} />)

    await user.click(screen.getByTestId("delete-course-material-button"))

    const dialog = await screen.findByRole("dialog")
    expect(
      screen.getByRole("heading", { name: "Delete Course Material" })
    ).toBeInTheDocument()
    expect(dialog).toHaveTextContent(MATERIAL.title)
    expect(dialog).toHaveTextContent(/cannot be undone/i)

    await user.click(screen.getByRole("button", { name: "Delete Permanently" }))

    await waitFor(() => {
      expect(routerMock.push).toHaveBeenCalledWith("/course-materials")
    })
    expect(routerMock.refresh).toHaveBeenCalledTimes(1)
    expect(deleteRequest).not.toBeNull()
    expect(deleteRequest!.url).toMatch(/\/api\/course-materials\/cm-edit-1$/)
    expect(deleteRequest!.method).toBe("DELETE")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(confirmSpy).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  test("shows DELETE errors and keeps the confirmation dialog open", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0, delay: null })

    server.use(
      http.delete("*/api/course-materials/:id", () =>
        HttpResponse.json(
          { error: "Only the author can delete this course material" },
          { status: 403 }
        )
      )
    )

    render(<CourseMaterialActions courseMaterial={AUTHOR_MATERIAL} />)

    await user.click(screen.getByTestId("delete-course-material-button"))
    await user.click(screen.getByRole("button", { name: "Delete Permanently" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only the author can delete this course material"
    )
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(routerMock.push).not.toHaveBeenCalled()
    expect(routerMock.refresh).not.toHaveBeenCalled()
    expect(
      screen.getByRole("button", { name: "Delete Permanently" })
    ).not.toBeDisabled()
  })
})

describe("Course Material detail Edited indicator", () => {
  test("shows Edited only when editedAt is non-null and keeps author actions available", async () => {
    server.use(
      http.get("*/api/course-materials/:id", () =>
        HttpResponse.json({
          id: "cm-detail-1",
          title: "Software Architecture Notes",
          courseMaterialType: "notes",
          academicPeriod: `${CURRENT_YEAR}/${CURRENT_YEAR + 1} semester 2`,
          fileName: "notes.pdf",
          mimeType: "application/pdf",
          fileSize: 2048,
          createdAt: "2026-11-11T12:00:00.000Z",
          editedAt: "2026-12-20T12:00:00.000Z",
          courseId: "course_cs201",
          courseCode: "CS201",
          courseName: "Data Structures",
          universityId: "uni_aau",
          universityName: "Addis Ababa University",
          departmentName: "Computer Science",
          studentId: AUTHOR_ID,
          studentName: "Abebe Bikila",
        })
      ),
      http.get("*/api/course-materials/:id/preview-url", () =>
        HttpResponse.json({
          url: "/api/files/test-preview.pdf?sig=test",
          expiresAt: new Date(Date.now() + 900_000).toISOString(),
        })
      )
    )

    const element = await CourseMaterialDetailPage({
      params: Promise.resolve({ id: "cm-detail-1" }),
    })
    render(element)

    expect(screen.getByTestId("edited-indicator")).toHaveTextContent(
      "Edited Dec 20, 2026"
    )
    expect(
      screen.getByTestId("course-material-author-actions")
    ).toBeInTheDocument()
    expect(screen.getByTestId("edit-course-material-button")).toBeVisible()
    expect(screen.getByTestId("delete-course-material-button")).toBeVisible()
  })
})
