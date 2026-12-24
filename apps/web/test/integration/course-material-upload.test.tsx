import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { MAX_FILE_SIZE_BYTES } from "@gibiverse/shared/types"
import { UploadCourseMaterialWizard } from "../../components/upload-course-material-wizard.js"
import { uploadCourseMaterial } from "../../lib/upload-course-material.js"
import { SAMPLE_UNIVERSITIES } from "../fixtures.js"
import { createDeferred, server, setupMswServer } from "./msw-server.js"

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
}))

setupMswServer()

beforeEach(() => {
  routerMock.push.mockReset()
  routerMock.replace.mockReset()
  routerMock.refresh.mockReset()
})

function createPdfFile(name = "midterm_exam_2026.pdf", sizeBytes = 1024) {
  const bytes = new Uint8Array(sizeBytes)
  const header = Buffer.from("%PDF-1.4")
  for (let i = 0; i < Math.min(header.length, bytes.length); i++) {
    bytes[i] = header[i] ?? 0
  }
  return new File([bytes], name, {
    type: "application/pdf",
  })
}

async function advanceToStep2(
  user: ReturnType<typeof userEvent.setup>,
  file: File
) {
  const fileInput =
    document.querySelector<HTMLInputElement>('input[type="file"]')
  expect(fileInput).not.toBeNull()
  await user.upload(fileInput!, file)
  await user.click(screen.getByRole("button", { name: /continue/i }))
  await screen.findByLabelText(/title/i)
}

function registerPresignedHandlers(options?: {
  onIntent?: (body: Record<string, unknown>) => void
  onPut?: (request: Request) => void
  onConfirm?: (body: Record<string, unknown>) => void
  materialId?: string
}) {
  server.use(
    http.post("*/api/course-materials/upload-intent", async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>
      options?.onIntent?.(body)
      return HttpResponse.json({
        uploadUrl: "/api/files/pending%2Ftest.pdf?sig=abc",
        uploadToken: "token.sig",
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
      })
    }),
    http.put("*/api/files/*", ({ request }) => {
      options?.onPut?.(request)
      return new HttpResponse(null, { status: 200 })
    }),
    http.post("*/api/course-materials", async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>
      options?.onConfirm?.(body)
      return HttpResponse.json(
        {
          id: options?.materialId ?? "cm-new-123",
          title: String(body.title ?? "Course Material"),
        },
        { status: 201 }
      )
    })
  )
}

describe("UploadCourseMaterialWizard (MSW presigned upload flow)", () => {
  test("requests upload-intent, PUTs directly to signed URL, confirms creation, and navigates to detail page", async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    let intentBody: Record<string, unknown> | null = null
    let putCalled = false
    let confirmBody: Record<string, unknown> | null = null

    registerPresignedHandlers({
      onIntent: (b) => {
        intentBody = b
      },
      onPut: (req) => {
        putCalled = req.method === "PUT"
      },
      onConfirm: (b) => {
        confirmBody = b
      },
      materialId: "cm-new-123",
    })

    render(
      <UploadCourseMaterialWizard
        open
        onOpenChange={onOpenChange}
        universities={SAMPLE_UNIVERSITIES}
        initialCourseId="course_cs101"
      />
    )

    const fileInput =
      document.querySelector<HTMLInputElement>('input[type="file"]')
    expect(fileInput?.getAttribute("accept")).toBe(".pdf,.docx,.pptx")

    const file = createPdfFile("midterm_exam_2026.pdf", 2048)
    await advanceToStep2(user, file)

    const titleInput = screen.getByLabelText(/title/i)
    await user.clear(titleInput)
    await user.type(titleInput, "Midterm Exam 2026")

    await user.click(screen.getByRole("button", { name: /^upload$/i }))

    await waitFor(() => {
      expect(routerMock.push).toHaveBeenCalledWith(
        "/course-materials/cm-new-123"
      )
    })
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(intentBody).toMatchObject({
      title: "Midterm Exam 2026",
      courseId: "course_cs101",
      courseMaterialType: "exam",
      fileName: "midterm_exam_2026.pdf",
      mimeType: "application/pdf",
      fileSize: 2048,
    })
    expect(putCalled).toBe(true)
    expect(confirmBody).toMatchObject({
      uploadToken: "token.sig",
      title: "Midterm Exam 2026",
      courseId: "course_cs101",
      courseMaterialType: "exam",
    })
  })

  test("step 2 uses University -> Course comboboxes without a Department picker", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const courseRequests: Array<{
      universityId: string | null
      pageSize: string | null
    }> = []

    server.use(
      http.get("*/api/courses", ({ request }) => {
        const params = new URL(request.url).searchParams
        courseRequests.push({
          universityId: params.get("universityId"),
          pageSize: params.get("pageSize"),
        })
        return HttpResponse.json({
          items: [
            {
              id: "course_cs101",
              code: "CS101",
              name: "Introduction to Computer Science",
              universityId: "uni_aau",
              universityName: "Addis Ababa University",
              departmentId: "dept_cs",
              departmentName: "Computer Science",
              materialsCount: 0,
              questionsCount: 0,
            },
          ],
          page: 1,
          pageSize: 20,
          total: 1,
          totalPages: 1,
          hasMore: false,
        })
      })
    )

    render(
      <UploadCourseMaterialWizard
        open
        onOpenChange={vi.fn()}
        universities={SAMPLE_UNIVERSITIES}
      />
    )

    await advanceToStep2(user, createPdfFile("cascade-notes.pdf", 1024))

    expect(screen.getByTestId("university-combobox")).toBeInTheDocument()
    expect(screen.getByTestId("course-combobox")).toBeInTheDocument()
    expect(screen.queryByTestId("department-combobox")).not.toBeInTheDocument()
    expect(screen.getByTestId("course-combobox-trigger")).toBeDisabled()

    await user.click(screen.getByTestId("university-combobox-trigger"))
    await user.click(
      await screen.findByTestId("university-combobox-option-uni_aau")
    )
    expect(screen.getByTestId("course-combobox-trigger")).toBeEnabled()

    await user.click(screen.getByTestId("course-combobox-trigger"))
    await user.click(
      await screen.findByTestId("course-combobox-option-course_cs101")
    )
    expect(courseRequests[0]).toEqual({
      universityId: "uni_aau",
      pageSize: "20",
    })
    expect(screen.getByTestId("course-combobox")).toHaveValue(
      "CS101 — Introduction to Computer Science"
    )
  })

  test("rejects empty (0-byte), image, unsupported format, and oversized files before upload", async () => {
    const user = userEvent.setup()
    let intentCalls = 0
    server.use(
      http.post("*/api/course-materials/upload-intent", () => {
        intentCalls += 1
        return HttpResponse.json({ error: "Should not run" }, { status: 400 })
      })
    )

    render(
      <UploadCourseMaterialWizard
        open
        onOpenChange={vi.fn()}
        universities={SAMPLE_UNIVERSITIES}
        initialCourseId="course_cs101"
      />
    )

    const fileInput =
      document.querySelector<HTMLInputElement>('input[type="file"]')
    expect(fileInput).not.toBeNull()

    // 0-byte empty file
    await user.upload(fileInput!, createPdfFile("empty.pdf", 0))
    expect(screen.getByText(/empty \(0 bytes\)/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /continue/i })).toBeDisabled()

    // Image file rejected in v2
    const pngFile = new File(["png"], "photo.png", { type: "image/png" })
    fireEvent.change(fileInput!, { target: { files: [pngFile] } })
    expect(screen.getByText(/unsupported format/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /continue/i })).toBeDisabled()

    // Unsupported extension
    const exeFile = new File(["binary"], "malware.exe", {
      type: "application/x-msdownload",
    })
    fireEvent.change(fileInput!, { target: { files: [exeFile] } })
    expect(screen.getByText(/unsupported format/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /continue/i })).toBeDisabled()

    // Oversized file
    const oversizedFile = {
      name: "huge.pdf",
      size: MAX_FILE_SIZE_BYTES + 1,
      type: "application/pdf",
    }
    fireEvent.change(fileInput!, { target: { files: [oversizedFile] } })
    expect(
      screen.getByText(/exceeds the maximum allowed limit/i)
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /continue/i })).toBeDisabled()

    expect(intentCalls).toBe(0)
  })

  test("shows uploading state while presigned PUT is pending", async () => {
    const user = userEvent.setup()
    const deferred = createDeferred()

    server.use(
      http.post("*/api/course-materials/upload-intent", () =>
        HttpResponse.json({
          uploadUrl: "/api/files/pending%2Fslow.pdf?sig=abc",
          uploadToken: "token.sig",
          expiresAt: new Date(Date.now() + 900_000).toISOString(),
        })
      ),
      http.put("*/api/files/*", async () => {
        await deferred.promise
        return new HttpResponse(null, { status: 200 })
      }),
      http.post("*/api/course-materials", () =>
        HttpResponse.json(
          { id: "cm-slow", title: "Slow Upload" },
          { status: 201 }
        )
      )
    )

    render(
      <UploadCourseMaterialWizard
        open
        onOpenChange={vi.fn()}
        universities={SAMPLE_UNIVERSITIES}
        initialCourseId="course_cs101"
      />
    )

    await advanceToStep2(user, createPdfFile("slow-notes.pdf", 1024))
    await user.click(screen.getByRole("button", { name: /^upload$/i }))

    expect(
      await screen.findByText(/uploading slow-notes\.pdf/i)
    ).toBeInTheDocument()

    deferred.resolve()
    await waitFor(() => {
      expect(routerMock.push).toHaveBeenCalledWith("/course-materials/cm-slow")
    })
  })

  test("surfaces API 500 error message and preserves metadata for retry", async () => {
    const user = userEvent.setup()
    let attempt = 0

    server.use(
      http.post("*/api/course-materials/upload-intent", () => {
        attempt += 1
        if (attempt === 1) {
          return HttpResponse.json(
            { error: "Storage bucket unavailable" },
            { status: 500 }
          )
        }
        return HttpResponse.json({
          uploadUrl: "/api/files/pending%2Fretry.pdf?sig=abc",
          uploadToken: "token.sig",
          expiresAt: new Date(Date.now() + 900_000).toISOString(),
        })
      }),
      http.put("*/api/files/*", () => new HttpResponse(null, { status: 200 })),
      http.post("*/api/course-materials", () =>
        HttpResponse.json(
          { id: "cm-retry-ok", title: "Retry Exam" },
          { status: 201 }
        )
      )
    )

    render(
      <UploadCourseMaterialWizard
        open
        onOpenChange={vi.fn()}
        universities={SAMPLE_UNIVERSITIES}
        initialCourseId="course_cs101"
      />
    )

    await advanceToStep2(user, createPdfFile("retry-exam.pdf", 1024))
    await user.click(screen.getByRole("button", { name: /^upload$/i }))

    expect(
      await screen.findByText("Storage bucket unavailable")
    ).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /retry upload/i }))

    await waitFor(() => {
      expect(routerMock.push).toHaveBeenCalledWith(
        "/course-materials/cm-retry-ok"
      )
    })
    expect(attempt).toBe(2)
  })

  test("handles network error during upload-intent", async () => {
    server.use(
      http.post("*/api/course-materials/upload-intent", () =>
        HttpResponse.error()
      )
    )

    await expect(
      uploadCourseMaterial({
        file: createPdfFile("notes.pdf", 256),
        title: "Notes",
        courseId: "course_cs101",
        courseMaterialType: "notes",
        academicPeriod: "2026/2027 semester 1",
      })
    ).rejects.toThrow("Network error during upload")
  })
})
