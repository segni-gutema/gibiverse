import { access } from "node:fs/promises"
import path from "node:path"
import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { MAX_FILE_SIZE_BYTES } from "@gibiverse/shared/types"
import db from "../../src/db/index.js"
import { courseMaterial } from "../../src/db/schema/course-material.js"
import {
  createIsolatedCourseMaterialApp,
  trackCreatedCourseMaterial,
} from "./course-material-helpers.js"
import {
  createAuthenticatedStudent,
  createTestScope,
  seedAcademicHierarchy,
} from "./fixtures.js"

describe("Course Materials HTTP integration", () => {
  it("POST /api/course-materials requires authentication", async () => {
    const scope = createTestScope("cm_unauth")
    const { app } = await createIsolatedCourseMaterialApp(
      "gibiverse-cm-unauth-"
    )
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "CM",
    })

    const form = new FormData()
    form.set("title", "Midterm Exam")
    form.set("courseId", academic.courseId)
    form.set("courseMaterialType", "exam")
    form.set("academicPeriod", "2024/2025 semester 1")
    form.set(
      "file",
      new File([Buffer.from("%PDF-1.4")], "midterm.pdf", {
        type: "application/pdf",
      })
    )

    const res = await app.request("/api/course-materials", {
      method: "POST",
      body: form,
    })
    expect(res.status).toBe(401)
  })

  it("POST /api/course-materials stores file in isolated local storage and creates Course Material record", async () => {
    const scope = createTestScope("cm_upload")
    const { app, storageDir } = await createIsolatedCourseMaterialApp(
      "gibiverse-cm-upload-"
    )
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "CM",
    })
    const student = await createAuthenticatedStudent({
      scope,
      label: "uploader",
    })

    const payload = Buffer.from("%PDF-1.4 midterm")
    const form = new FormData()
    form.set("title", "CS Midterm 2024")
    form.set("courseId", academic.courseId)
    form.set("courseMaterialType", "exam")
    form.set("academicPeriod", "2024/2025 semester 1")
    form.set(
      "file",
      new File([payload], "cs-midterm.pdf", {
        type: "application/pdf",
      })
    )

    const res = await app.request("/api/course-materials", {
      method: "POST",
      headers: { cookie: student.cookie },
      body: form,
    })
    expect(res.status).toBe(201)

    const body = (await res.json()) as {
      id: string
      title: string
      courseId: string
      userId: string
      courseMaterialType: string
      academicPeriod: string
      fileName: string
      mimeType: string
      fileSize: number
      filePath: string
    }
    trackCreatedCourseMaterial(body.id)

    expect(body.title).toBe("CS Midterm 2024")
    expect(body.courseId).toBe(academic.courseId)
    expect(body.userId).toBe(student.userId)
    expect(body.courseMaterialType).toBe("exam")
    expect(body.academicPeriod).toBe("2024/2025 semester 1")
    expect(body.fileName).toBe("cs-midterm.pdf")
    expect(body.mimeType).toBe("application/pdf")
    expect(body.fileSize).toBe(payload.byteLength)
    expect(body.filePath.startsWith("course-materials/")).toBe(true)

    await expect(
      access(path.join(storageDir, body.filePath))
    ).resolves.toBeUndefined()

    const [row] = await db
      .select()
      .from(courseMaterial)
      .where(eq(courseMaterial.id, body.id))
    expect(row).toBeDefined()
    expect(row?.title).toBe("CS Midterm 2024")
    expect(row?.userId).toBe(student.userId)
    expect(row?.courseMaterialType).toBe("exam")
    expect(row?.academicPeriod).toBe("2024/2025 semester 1")
  })

  it("POST /api/course-materials rejects empty attachments", async () => {
    const scope = createTestScope("cm_empty")
    const { app } = await createIsolatedCourseMaterialApp("gibiverse-cm-empty-")
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "CE",
    })
    const student = await createAuthenticatedStudent({ scope, label: "empty" })

    const form = new FormData()
    form.set("title", "Empty PDF")
    form.set("courseId", academic.courseId)
    form.set("courseMaterialType", "notes")
    form.set("academicPeriod", "2024/2025 semester 1")
    form.set(
      "file",
      new File([], "empty.pdf", {
        type: "application/pdf",
      })
    )

    const res = await app.request("/api/course-materials", {
      method: "POST",
      headers: { cookie: student.cookie },
      body: form,
    })
    expect(res.status).toBe(400)
    const body = (await res.json()) as { error: string }
    expect(body.error).toMatch(/empty/i)
  })

  it("POST /api/course-materials rejects oversized attachments (>50 MB)", async () => {
    const scope = createTestScope("cm_oversized")
    const { app } = await createIsolatedCourseMaterialApp("gibiverse-cm-big-")
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "CB",
    })
    const student = await createAuthenticatedStudent({ scope, label: "big" })

    const oversized = new Uint8Array(MAX_FILE_SIZE_BYTES + 1)
    const form = new FormData()
    form.set("title", "Oversized PDF")
    form.set("courseId", academic.courseId)
    form.set("courseMaterialType", "slides")
    form.set("academicPeriod", "2024/2025 semester 1")
    form.set(
      "file",
      new File([oversized], "huge.pdf", {
        type: "application/pdf",
      })
    )

    const res = await app.request("/api/course-materials", {
      method: "POST",
      headers: { cookie: student.cookie },
      body: form,
    })
    expect(res.status).toBe(400)
    const body = (await res.json()) as { error: string }
    expect(body.error).toMatch(/50\s*MB|exceeds|size/i)
  })

  it("POST /api/course-materials rejects disallowed formats", async () => {
    const scope = createTestScope("cm_badfmt")
    const { app } = await createIsolatedCourseMaterialApp(
      "gibiverse-cm-badfmt-"
    )
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "CF",
    })
    const student = await createAuthenticatedStudent({ scope, label: "badfmt" })

    const form = new FormData()
    form.set("title", "Bad File")
    form.set("courseId", academic.courseId)
    form.set("courseMaterialType", "other")
    form.set("academicPeriod", "2024/2025 semester 2")
    form.set(
      "file",
      new File([Buffer.from("MZ")], "virus.exe", {
        type: "application/x-msdownload",
      })
    )

    const res = await app.request("/api/course-materials", {
      method: "POST",
      headers: { cookie: student.cookie },
      body: form,
    })
    expect(res.status).toBe(400)
    const body = (await res.json()) as { error: string }
    expect(body.error).toMatch(/unsupported|invalid|format/i)
  })

  it("POST /api/course-materials rejects invalid Academic Period and Course Material Type", async () => {
    const scope = createTestScope("cm_zod")
    const { app } = await createIsolatedCourseMaterialApp("gibiverse-cm-zod-")
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "CZ",
    })
    const student = await createAuthenticatedStudent({ scope, label: "zod" })

    const formPeriod = new FormData()
    formPeriod.set("title", "Period Test")
    formPeriod.set("courseId", academic.courseId)
    formPeriod.set("courseMaterialType", "exam")
    formPeriod.set("academicPeriod", "1990")
    formPeriod.set(
      "file",
      new File([Buffer.from("%PDF-1.4")], "test.pdf", {
        type: "application/pdf",
      })
    )

    const resPeriod = await app.request("/api/course-materials", {
      method: "POST",
      headers: { cookie: student.cookie },
      body: formPeriod,
    })
    expect(resPeriod.status).toBe(400)
    const bodyPeriod = (await resPeriod.json()) as { error: string }
    expect(bodyPeriod.error).toMatch(/academic period/i)

    const formType = new FormData()
    formType.set("title", "Type Test")
    formType.set("courseId", academic.courseId)
    formType.set("courseMaterialType", "handout")
    formType.set("academicPeriod", "2024/2025 semester 1")
    formType.set(
      "file",
      new File([Buffer.from("%PDF-1.4")], "test.pdf", {
        type: "application/pdf",
      })
    )

    const resType = await app.request("/api/course-materials", {
      method: "POST",
      headers: { cookie: student.cookie },
      body: formType,
    })
    expect(resType.status).toBe(400)
    const bodyType = (await resType.json()) as { error: string }
    expect(bodyType.error).toMatch(/course material type/i)
  })

  it("GET /api/course-materials validates query parameters at route boundary with Zod", async () => {
    const { app } = await createIsolatedCourseMaterialApp("gibiverse-cm-query-")
    const res = await app.request(
      "/api/course-materials?courseMaterialType=invalid_type"
    )
    expect(res.status).toBe(400)
    const body = (await res.json()) as { error: string }
    expect(body.error).toMatch(/course material type/i)
  })
})
