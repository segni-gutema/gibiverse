import { describe, expect, it } from "vitest"
import {
  createIsolatedCourseMaterialApp,
  trackCreatedCourseMaterial,
  uploadMaterialViaPresignedFlow,
} from "./course-material-helpers.js"
import {
  createAuthenticatedStudent,
  createTestScope,
  seedAcademicHierarchy,
} from "./fixtures.js"

const pdfBytes = Buffer.from("%PDF-1.4 detail-preview bytes 0123456789")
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

  const { confirmRes } = await uploadMaterialViaPresignedFlow({
    app,
    cookie: student.cookie,
    title: "CS Midterm 2024",
    courseId: academic.courseId,
    courseMaterialType: "exam",
    academicPeriod: "2024/2025 semester 1",
    fileName: originalFileName,
    mimeType: "application/pdf",
    data: pdfBytes,
  })
  expect(confirmRes.status).toBe(201)
  const created = (await confirmRes.json()) as { id: string }
  trackCreatedCourseMaterial(created.id)

  return {
    app,
    scope,
    academic,
    student,
    courseMaterialId: created.id,
  }
}

describe("Course Materials detail, preview-url, and 302 download integration", () => {
  it("GET /api/course-materials/:id returns Course Material detail metadata", async () => {
    const fx = await uploadFixtureMaterial("cm_detail_meta")

    const res = await fx.app.request(
      `/api/course-materials/${fx.courseMaterialId}`
    )
    expect(res.status).toBe(200)

    const body = (await res.json()) as {
      id: string
      title: string
      fileName: string
      mimeType: string
      fileSize: number
      courseId: string
      studentId: string
      studentName: string
    }

    expect(body.id).toBe(fx.courseMaterialId)
    expect(body.title).toBe("CS Midterm 2024")
    expect(body.fileName).toBe(originalFileName)
    expect(body.mimeType).toBe("application/pdf")
    expect(body.fileSize).toBe(pdfBytes.byteLength)
    expect(body.courseId).toBe(fx.academic.courseId)
    expect(body.studentId).toBe(fx.student.userId)
    expect(body.studentName).toBe("Detail Student")
  })

  it("GET /api/course-materials/:id/download returns 302 redirect to attachment URL", async () => {
    const fx = await uploadFixtureMaterial("cm_detail_dl")

    const redirectRes = await fx.app.request(
      `/api/course-materials/${fx.courseMaterialId}/download`,
      { redirect: "manual" }
    )
    expect(redirectRes.status).toBe(302)
    const location = redirectRes.headers.get("location")
    expect(location).toBeTruthy()
    expect(location).toContain("disposition=attachment")

    const fileRes = await fx.app.request(location!)
    expect(fileRes.status).toBe(200)
    expect(fileRes.headers.get("content-type")).toBe("application/pdf")
    expect(fileRes.headers.get("x-content-type-options")).toBe("nosniff")
    const disposition = fileRes.headers.get("content-disposition") ?? ""
    expect(disposition).toMatch(/^attachment;/i)
    expect(disposition).toContain('filename="CS Midterm 2024.pdf"')
    const bytes = Buffer.from(await fileRes.arrayBuffer())
    expect(bytes.equals(pdfBytes)).toBe(true)
  })

  it("GET /api/course-materials/:id/preview-url returns inline URL supporting Range/206", async () => {
    const fx = await uploadFixtureMaterial("cm_detail_prev")

    const previewRes = await fx.app.request(
      `/api/course-materials/${fx.courseMaterialId}/preview-url`
    )
    expect(previewRes.status).toBe(200)
    const body = (await previewRes.json()) as { url: string; expiresAt: string }
    expect(body.url).toContain("disposition=inline")
    expect(body.expiresAt).toBeTruthy()

    const rangeRes = await fx.app.request(body.url, {
      headers: { range: "bytes=0-4" },
    })
    expect(rangeRes.status).toBe(206)
    expect(rangeRes.headers.get("x-content-type-options")).toBe("nosniff")
    expect(rangeRes.headers.get("content-range")).toBe(
      `bytes 0-4/${pdfBytes.byteLength}`
    )
    const slice = Buffer.from(await rangeRes.arrayBuffer())
    expect(slice.toString("utf8")).toBe("%PDF-")
  })

  it("returns 404 for unknown Course Material on detail, download, and preview-url", async () => {
    const { app } = await createIsolatedCourseMaterialApp("gibiverse-cm-404-")

    expect(
      (await app.request("/api/course-materials/does-not-exist")).status
    ).toBe(404)
    expect(
      (await app.request("/api/course-materials/does-not-exist/download"))
        .status
    ).toBe(404)
    expect(
      (await app.request("/api/course-materials/does-not-exist/preview-url"))
        .status
    ).toBe(404)
  })
})
