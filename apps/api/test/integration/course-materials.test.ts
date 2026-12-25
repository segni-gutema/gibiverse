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
  uploadMaterialViaPresignedFlow,
} from "./course-material-helpers.js"
import {
  createAuthenticatedStudent,
  createTestScope,
  seedAcademicHierarchy,
} from "./fixtures.js"

describe("Course Materials HTTP integration (presigned flow)", () => {
  it("POST /api/course-materials/upload-intent and POST /api/course-materials require authentication", async () => {
    const scope = createTestScope("cm_unauth")
    const { app } = await createIsolatedCourseMaterialApp(
      "gibiverse-cm-unauth-"
    )
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "CM",
    })

    const intentRes = await app.request("/api/course-materials/upload-intent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Midterm Exam",
        courseId: academic.courseId,
        courseMaterialType: "exam",
        academicPeriod: "2024/2025 semester 1",
        fileName: "midterm.pdf",
        mimeType: "application/pdf",
        fileSize: 100,
      }),
    })
    expect(intentRes.status).toBe(401)

    const confirmRes = await app.request("/api/course-materials", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        uploadToken: "fake.token",
        title: "Midterm Exam",
        courseId: academic.courseId,
        courseMaterialType: "exam",
        academicPeriod: "2024/2025 semester 1",
      }),
    })
    expect(confirmRes.status).toBe(401)
  })

  it("uploads via upload-intent -> HMAC PUT (no cookie) -> confirm and promotes to canonical key", async () => {
    const scope = createTestScope("cm_upload")
    const { app, storageDir, storage } = await createIsolatedCourseMaterialApp(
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

    const payload = Buffer.from("%PDF-1.4 midterm exam payload")
    const { putRes, confirmRes } = await uploadMaterialViaPresignedFlow({
      app,
      cookie: student.cookie,
      title: "CS Midterm 2024",
      courseId: academic.courseId,
      courseMaterialType: "exam",
      academicPeriod: "2024/2025 semester 1",
      fileName: "cs-midterm.pdf",
      mimeType: "application/pdf",
      data: payload,
    })

    expect(putRes.status).toBe(200)
    expect(confirmRes.status).toBe(201)

    const body = (await confirmRes.json()) as {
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
    expect(await storage.head(body.filePath)).toEqual({
      size: payload.byteLength,
      contentType: "application/pdf",
    })

    const [row] = await db
      .select()
      .from(courseMaterial)
      .where(eq(courseMaterial.id, body.id))
    expect(row).toBeDefined()
    expect(row?.title).toBe("CS Midterm 2024")
  })

  it("rejects mismatched magic bytes on confirm and deletes the pending object", async () => {
    const scope = createTestScope("cm_magic")
    const { app, storage } = await createIsolatedCourseMaterialApp(
      "gibiverse-cm-magic-"
    )
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "MG",
    })
    const student = await createAuthenticatedStudent({
      scope,
      label: "magic",
    })

    const spoofedBytes = Buffer.from("NOT_A_REAL_PDF_FILE")
    const { intent, confirmRes } = await uploadMaterialViaPresignedFlow({
      app,
      cookie: student.cookie,
      title: "Spoofed PDF",
      courseId: academic.courseId,
      courseMaterialType: "notes",
      academicPeriod: "2024/2025 semester 1",
      fileName: "spoofed.pdf",
      mimeType: "application/pdf",
      data: spoofedBytes,
    })

    expect(confirmRes.status).toBe(400)
    const body = (await confirmRes.json()) as { error: string }
    expect(body.error).toMatch(/content does not match/i)

    // Pending object must be deleted after magic-byte rejection
    const key = decodeURIComponent(
      new URL(intent.uploadUrl, "http://localhost").pathname.replace(
        "/api/files/",
        ""
      )
    )
    expect(await storage.head(key)).toBeNull()
  })

  it("rejects invalid PUT Content-Length and invalid/missing HMAC signature on /api/files/:key", async () => {
    const scope = createTestScope("cm_hmac")
    const { app } = await createIsolatedCourseMaterialApp("gibiverse-cm-hmac-")
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "HM",
    })
    const student = await createAuthenticatedStudent({ scope, label: "hmac" })

    const intentRes = await app.request("/api/course-materials/upload-intent", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: student.cookie,
      },
      body: JSON.stringify({
        title: "Valid PDF",
        courseId: academic.courseId,
        courseMaterialType: "notes",
        academicPeriod: "2024/2025 semester 1",
        fileName: "valid.pdf",
        mimeType: "application/pdf",
        fileSize: 16,
      }),
    })
    expect(intentRes.status).toBe(200)
    const intent = (await intentRes.json()) as { uploadUrl: string }

    // Wrong body size
    const wrongSizeRes = await app.request(intent.uploadUrl, {
      method: "PUT",
      headers: {
        "content-type": "application/pdf",
        "content-length": "5",
      },
      body: new Uint8Array(Buffer.from("12345")),
    })
    expect(wrongSizeRes.status).toBe(400)

    // Tampered signature
    const tamperedUrl = intent.uploadUrl.replace(/sig=[^&]+/, "sig=deadbeef")
    const badSigRes = await app.request(tamperedUrl, {
      method: "PUT",
      headers: {
        "content-type": "application/pdf",
        "content-length": "16",
      },
      body: new Uint8Array(Buffer.from("%PDF-1.4 1234567")),
    })
    expect(badSigRes.status).toBe(403)
  })

  it("upload-intent rejects empty, oversized, image, and disallowed formats", async () => {
    const scope = createTestScope("cm_invalid_intent")
    const { app } = await createIsolatedCourseMaterialApp(
      "gibiverse-cm-invalid-intent-"
    )
    const academic = await seedAcademicHierarchy({
      scope,
      courseCodeTag: "CI",
    })
    const student = await createAuthenticatedStudent({
      scope,
      label: "invalid",
    })

    const cases = [
      {
        name: "empty.pdf",
        mimeType: "application/pdf",
        fileSize: 0,
      },
      {
        name: "huge.pdf",
        mimeType: "application/pdf",
        fileSize: MAX_FILE_SIZE_BYTES + 1,
      },
      {
        name: "photo.png",
        mimeType: "image/png",
        fileSize: 100,
      },
      {
        name: "virus.exe",
        mimeType: "application/x-msdownload",
        fileSize: 100,
      },
    ]

    for (const fileCase of cases) {
      const res = await app.request("/api/course-materials/upload-intent", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: student.cookie,
        },
        body: JSON.stringify({
          title: "Invalid File",
          courseId: academic.courseId,
          courseMaterialType: "notes",
          academicPeriod: "2024/2025 semester 1",
          fileName: fileCase.name,
          mimeType: fileCase.mimeType,
          fileSize: fileCase.fileSize,
        }),
      })
      expect(res.status, `expected 400 for ${fileCase.name}`).toBe(400)
    }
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
