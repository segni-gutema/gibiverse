import { render } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { expect, test, vi } from "vitest"
import CourseMaterialDetailPage from "../../app/course-materials/[id]/page.js"
import { setupMswServer } from "./msw-server.js"

vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({ data: null, isPending: false }),
}))

const server = setupMswServer()

test("CourseMaterialDetailPage renders universityName and departmentName from a single detail fetch", async () => {
  const requestedUrls: string[] = []
  server.use(
    http.get("*/api/course-materials/:id", ({ request }) => {
      requestedUrls.push(request.url)
      return HttpResponse.json({
        id: "cm-astu-1",
        title: "Software Architecture Notes",
        courseMaterialType: "notes",
        academicPeriod: "2024/2025 semester 2",
        fileName: "notes.pdf",
        mimeType: "application/pdf",
        fileSize: 2048,
        createdAt: "2026-11-11T12:00:00.000Z",
        editedAt: null,
        courseId: "c-2",
        courseCode: "SE301",
        courseName: "Software Architecture",
        universityId: "u-astu",
        universityName: "Adama Science and Technology University",
        departmentName: "Software Engineering",
        studentId: "s-1",
        studentName: "Abebe Bikila",
      })
    })
  )

  const element = await CourseMaterialDetailPage({
    params: Promise.resolve({ id: "cm-astu-1" }),
  })

  expect(requestedUrls).toHaveLength(1)
  expect(requestedUrls[0] ?? "").toMatch(/\/api\/course-materials\/cm-astu-1$/)

  const { container } = render(element)
  expect(container).toHaveTextContent(/Adama Science and Technology University/)
  expect(container).toHaveTextContent(/Software Engineering/)
  expect(container).not.toHaveTextContent(/Gibiverse University/)
  expect(container).not.toHaveTextContent(/Computer Science/)
  expect(container).not.toHaveTextContent(/Edited/)
})
