import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { MAX_FILE_SIZE_BYTES } from "@gibiverse/shared/types"
import { UploadCourseMaterialWizard } from "../../components/upload-course-material-wizard.js"
import { uploadCourseMaterial } from "../../lib/upload-course-material.js"
import { SAMPLE_COURSES, SAMPLE_UNIVERSITIES } from "../fixtures.js"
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
  return new File([new Uint8Array(sizeBytes)], name, {
    type: "application/pdf",
  })
}

async function parseMultipartFields(request: Request) {
  const raw = await request.text()
  const fields: Record<string, string> = {}
  let fileName: string | null = null

  const parts = raw.split(/--[^\r\n]+/)
  for (const part of parts) {
    const nameMatch = /name="([^"]+)"/.exec(part)
    if (!nameMatch?.[1]) continue
    const fileMatch = /filename="([^"]+)"/.exec(part)
    if (fileMatch?.[1]) {
      fileName = fileMatch[1]
      continue
    }
    const headerEnd = part.indexOf("\r\n\r\n")
    if (headerEnd === -1) continue
    fields[nameMatch[1]] = part.slice(headerEnd + 4).trim()
  }

  return { fields, fileName }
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

describe("UploadCourseMaterialWizard (MSW multipart upload)", () => {
  test("uploads a Course Material via multipart POST, sends metadata fields, and navigates to the new detail page", async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    const captured: {
      value: { fields: Record<string, string>; fileName: string | null } | null
    } = { value: null }

    server.use(
      http.post("*/api/course-materials", async ({ request }) => {
        captured.value = await parseMultipartFields(request)
        return HttpResponse.json(
          { id: "cm-new-123", title: "Midterm Exam 2026" },
          { status: 201 }
        )
      })
    )

    render(
      <UploadCourseMaterialWizard
        open
        onOpenChange={onOpenChange}
        universities={SAMPLE_UNIVERSITIES}
        courses={SAMPLE_COURSES}
        initialCourseId="course_cs101"
      />
    )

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

    expect(captured.value).not.toBeNull()
    expect(captured.value?.fileName).toBe("midterm_exam_2026.pdf")
    expect(captured.value?.fields.title).toBe("Midterm Exam 2026")
    expect(captured.value?.fields.courseId).toBe("course_cs101")
    expect(captured.value?.fields.courseMaterialType).toBe("exam")
    expect(captured.value?.fields.academicPeriod).toBeTruthy()
  })

  test("rejects empty (0-byte), unsupported format, and oversized files before upload", async () => {
    const user = userEvent.setup()
    let uploadCalls = 0
    server.use(
      http.post("*/api/course-materials", () => {
        uploadCalls += 1
        return HttpResponse.json({ id: "cm-should-not-exist", title: "Nope" })
      })
    )

    render(
      <UploadCourseMaterialWizard
        open
        onOpenChange={vi.fn()}
        universities={SAMPLE_UNIVERSITIES}
        courses={SAMPLE_COURSES}
        initialCourseId="course_cs101"
      />
    )

    const fileInput =
      document.querySelector<HTMLInputElement>('input[type="file"]')
    expect(fileInput).not.toBeNull()

    // 0-byte empty file
    const emptyFile = createPdfFile("empty.pdf", 0)
    await user.upload(fileInput!, emptyFile)
    expect(screen.getByText(/empty \(0 bytes\)/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /continue/i })).toBeDisabled()

    // Unsupported extension (fireEvent bypasses input[accept] filtering in userEvent)
    const exeFile = new File(["binary"], "malware.exe", {
      type: "application/x-msdownload",
    })
    fireEvent.change(fileInput!, { target: { files: [exeFile] } })
    expect(screen.getByText(/unsupported format/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /continue/i })).toBeDisabled()

    // Oversized file exceeding MAX_FILE_SIZE_BYTES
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

    expect(uploadCalls).toBe(0)
  })

  test("disables Upload button when title is empty/whitespace and preserves special characters in title", async () => {
    const user = userEvent.setup()
    let capturedTitle: string | null = null

    server.use(
      http.post("*/api/course-materials", async ({ request }) => {
        const parsed = await parseMultipartFields(request)
        capturedTitle = parsed.fields.title ?? null
        return HttpResponse.json(
          { id: "cm-special", title: String(capturedTitle) },
          { status: 201 }
        )
      })
    )

    render(
      <UploadCourseMaterialWizard
        open
        onOpenChange={vi.fn()}
        universities={SAMPLE_UNIVERSITIES}
        courses={SAMPLE_COURSES}
        initialCourseId="course_cs101"
      />
    )

    await advanceToStep2(user, createPdfFile("notes & labs (v2).pdf", 512))

    const titleInput = screen.getByLabelText(/title/i)
    await user.clear(titleInput)
    await user.type(titleInput, "   ")
    expect(screen.getByRole("button", { name: /^upload$/i })).toBeDisabled()

    const specialTitle = `CS101 — Trees & Graphs <O(n log n)> "Final"`
    await user.clear(titleInput)
    await user.type(titleInput, specialTitle)
    await user.click(screen.getByRole("button", { name: /^upload$/i }))

    await waitFor(() => {
      expect(routerMock.push).toHaveBeenCalledWith(
        "/course-materials/cm-special"
      )
    })
    expect(capturedTitle).toBe(specialTitle)
  })

  test("shows uploading state while a slow upload request is pending", async () => {
    const user = userEvent.setup()
    const deferred = createDeferred()

    server.use(
      http.post("*/api/course-materials", async () => {
        await deferred.promise
        return HttpResponse.json(
          { id: "cm-slow", title: "Slow Upload" },
          { status: 201 }
        )
      })
    )

    render(
      <UploadCourseMaterialWizard
        open
        onOpenChange={vi.fn()}
        universities={SAMPLE_UNIVERSITIES}
        courses={SAMPLE_COURSES}
        initialCourseId="course_cs101"
      />
    )

    await advanceToStep2(user, createPdfFile("slow-notes.pdf", 1024))
    await user.click(screen.getByRole("button", { name: /^upload$/i }))

    expect(
      await screen.findByText(/uploading slow-notes\.pdf/i)
    ).toBeInTheDocument()
    expect(screen.getByText("0%")).toBeInTheDocument()

    deferred.resolve()
    await waitFor(() => {
      expect(routerMock.push).toHaveBeenCalledWith("/course-materials/cm-slow")
    })
  })

  test("surfaces API 500 error message and preserves metadata for a successful retry", async () => {
    const user = userEvent.setup()
    let attempt = 0

    server.use(
      http.post("*/api/course-materials", () => {
        attempt += 1
        if (attempt === 1) {
          return HttpResponse.json(
            { error: "Storage bucket unavailable" },
            { status: 500 }
          )
        }
        return HttpResponse.json(
          { id: "cm-retry-ok", title: "Retry Exam" },
          { status: 201 }
        )
      })
    )

    render(
      <UploadCourseMaterialWizard
        open
        onOpenChange={vi.fn()}
        universities={SAMPLE_UNIVERSITIES}
        courses={SAMPLE_COURSES}
        initialCourseId="course_cs101"
      />
    )

    await advanceToStep2(user, createPdfFile("retry-exam.pdf", 1024))
    await user.click(screen.getByRole("button", { name: /^upload$/i }))

    expect(
      await screen.findByText("Storage bucket unavailable")
    ).toBeInTheDocument()
    expect(
      screen.getByText(/your file and metadata are still here/i)
    ).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /retry upload/i }))

    await waitFor(() => {
      expect(routerMock.push).toHaveBeenCalledWith(
        "/course-materials/cm-retry-ok"
      )
    })
    expect(attempt).toBe(2)
  })

  test("falls back to status message on non-JSON 500 and handles network errors", async () => {
    server.use(
      http.post("*/api/course-materials", () => {
        return new HttpResponse("Internal Server Error", {
          status: 500,
          headers: { "content-type": "text/plain" },
        })
      })
    )

    await expect(
      uploadCourseMaterial({
        file: createPdfFile("notes.pdf", 256),
        title: "Notes",
        courseId: "course_cs101",
        courseMaterialType: "notes",
        academicPeriod: "2026/2027 semester 1",
      })
    ).rejects.toThrow("Upload failed (500)")

    server.use(http.post("*/api/course-materials", () => HttpResponse.error()))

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
