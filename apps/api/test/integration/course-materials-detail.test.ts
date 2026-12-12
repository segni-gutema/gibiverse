import { describe, expect, it } from "vitest"
import {
  createIsolatedCourseMaterialApp,
  trackCreatedCourseMaterial,
} from "./course-material-helpers.js"
import {
  createAuthenticatedStudent,
  createTestScope,
  seedAcademicHierarchy,
} from "./fixtures.js"

const pdfBytes = Buffer.from("%PDF-1.4 detail-preview")
const originalFileName = "CS Midterm 2024.pdf"

async function uploadFixtureMaterial(prefix: string) {
  const scope = createTestScope(prefix)
  const { app } = await createIsolatedCourseMaterialApp(`gibiverse-${prefix}-`)
  const academic = await seedAcademicHierarchy({
    scope,
    universityName: `Detail Uni ${scope.suffix}`,
    departmentName: `Detail Dept ${scope.suffix}`,
    courseName: "Detail Course",
    courseCodeTag: "DT",
  })
  const student = await createAuthenticatedStudent({
    scope,
    label: "detail",
    name: "Detail Student",
  })

  const form = new FormData()
  form.set("title", "CS Midterm 2024")
  form.set("courseId", academic.courseId)
  form.set("courseMaterialType", "exam")
  form.set("academicPeriod", "2024/2025 semester 1")
  form.set(
    "file",
    new File([pdfBytes], originalFileName, {
      type: "application/pdf",
    })
  )

  const createRes = await app.request("/api/course-materials", {
    method: "POST",
    headers: { cookie: student.cookie },
    body: form,
  })
  expect(createRes.status).toBe(201)
  const created = (await createRes.json()) as { id: string }
  trackCreatedCourseMaterial(created.id)

  return {
    app,
    scope,
    academic,
    student,
    courseMaterialId: created.id,
  }
}

describe("Course Materials detail, preview, and download integration", () => {
  it("GET /api/course-materials/:id returns Course Material detail metadata", async () => {
    const fx = await uploadFixtureMaterial("cm_detail_meta")

    const res = await fx.app.request(
      `/api/course-materials/${fx.courseMaterialId}`
    )
    expect(res.status).toBe(200)

    const body = (await res.json()) as {
      id: string
      title: string
      courseMaterialType: string
      academicPeriod: string
      fileName: string
      mimeType: string
      fileSize: number
      createdAt: string
      courseId: string
      courseCode: string
      courseName: string
      universityId: string
      universityName: string
      departmentName: string
      studentId: string
      studentName: string
    }

    expect(body.id).toBe(fx.courseMaterialId)
    expect(body.title).toBe("CS Midterm 2024")
    expect(body.courseMaterialType).toBe("exam")
    expect(body.academicPeriod).toBe("2024/2025 semester 1")
    expect(body.fileName).toBe(originalFileName)
    expect(body.mimeType).toBe("application/pdf")
    expect(body.fileSize).toBe(pdfBytes.byteLength)
    expect(body.createdAt).toBeTruthy()
    expect(body.courseId).toBe(fx.academic.courseId)
    expect(body.courseCode).toBe(fx.academic.courseCode)
    expect(body.courseName).toBe("Detail Course")
    expect(body.universityId).toBe(fx.academic.universityId)
    expect(body.universityName).toBe(`Detail Uni ${fx.scope.suffix}`)
    expect(body.departmentName).toBe(`Detail Dept ${fx.scope.suffix}`)
    expect(body.studentId).toBe(fx.student.userId)
    expect(body.studentName).toBe("Detail Student")
  })

  it("GET /api/course-materials/:id/download streams attachment with original filename", async () => {
    const fx = await uploadFixtureMaterial("cm_detail_dl")

    const res = await fx.app.request(
      `/api/course-materials/${fx.courseMaterialId}/download`
    )
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe("application/pdf")
    const disposition = res.headers.get("content-disposition") ?? ""
    expect(disposition).toMatch(/^attachment;/i)
    expect(disposition).toContain('filename="CS Midterm 2024.pdf"')
    const bytes = Buffer.from(await res.arrayBuffer())
    expect(bytes.equals(pdfBytes)).toBe(true)
  })

  it("GET /api/course-materials/:id/preview streams inline with matching MIME type", async () => {
    const fx = await uploadFixtureMaterial("cm_detail_prev")

    const res = await fx.app.request(
      `/api/course-materials/${fx.courseMaterialId}/preview`
    )
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe("application/pdf")
    const disposition = res.headers.get("content-disposition") ?? ""
    expect(disposition).toMatch(/^inline;/i)
    expect(disposition).toContain('filename="CS Midterm 2024.pdf"')
    const bytes = Buffer.from(await res.arrayBuffer())
    expect(bytes.equals(pdfBytes)).toBe(true)
  })

  it("GET /api/course-materials/:id returns 404 for unknown Course Material", async () => {
    const { app } = await createIsolatedCourseMaterialApp(
      "gibiverse-cm-404-detail-"
    )
    const res = await app.request("/api/course-materials/does-not-exist")
    expect(res.status).toBe(404)
    const body = (await res.json()) as { error: string }
    expect(body.error).toMatch(/not found/i)
  })

  it("GET /api/course-materials/:id/download returns 404 for unknown Course Material", async () => {
    const { app } = await createIsolatedCourseMaterialApp(
      "gibiverse-cm-404-dl-"
    )
    const res = await app.request(
      "/api/course-materials/does-not-exist/download"
    )
    expect(res.status).toBe(404)
    const body = (await res.json()) as { error: string }
    expect(body.error).toMatch(/not found/i)
  })

  it("GET /api/course-materials/:id/preview returns 404 for unknown Course Material", async () => {
    const { app } = await createIsolatedCourseMaterialApp(
      "gibiverse-cm-404-prev-"
    )
    const res = await app.request(
      "/api/course-materials/does-not-exist/preview"
    )
    expect(res.status).toBe(404)
    const body = (await res.json()) as { error: string }
    expect(body.error).toMatch(/not found/i)
  })
})
