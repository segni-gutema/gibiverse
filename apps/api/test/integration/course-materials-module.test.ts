import { describe, expect, it } from "vitest"
import { MAX_FILE_SIZE_BYTES } from "@gibiverse/shared/types"
import db from "../../src/db/index.js"
import { createCourseMaterials } from "../../src/modules/course-materials/index.js"
import {
  InMemoryStorage,
  TEST_SIGNING_SECRET,
  trackCreatedCourseMaterial,
} from "./course-material-helpers.js"
import {
  createTestScope,
  seedAcademicHierarchy,
  seedStudent,
} from "./fixtures.js"

function setupModule() {
  const storage = new InMemoryStorage()
  const courseMaterials = createCourseMaterials({
    db,
    storage,
    signingSecret: TEST_SIGNING_SECRET,
  })
  return { storage, courseMaterials }
}

async function createAndConfirm(params: {
  storage: InMemoryStorage
  courseMaterials: ReturnType<typeof createCourseMaterials>
  student: { id: string; name: string }
  title: string
  courseId: string
  courseMaterialType: string
  academicPeriod: string
  fileName: string
  mimeType: string
  data: Buffer
}) {
  const intent = await params.courseMaterials.createUploadIntent({
    student: params.student,
    title: params.title,
    courseId: params.courseId,
    courseMaterialType: params.courseMaterialType,
    academicPeriod: params.academicPeriod,
    fileName: params.fileName,
    mimeType: params.mimeType,
    fileSize: params.data.byteLength,
  })
  if (!intent.ok) return intent

  const url = new URL(intent.data.uploadUrl, "http://localhost")
  const pendingKey = decodeURIComponent(
    url.pathname.replace("/fake-upload/", "")
  )
  params.storage.seed(pendingKey, params.data, {
    contentType: params.mimeType,
  })

  return params.courseMaterials.confirmUpload({
    student: params.student,
    uploadToken: intent.data.uploadToken,
    title: params.title,
    courseId: params.courseId,
    courseMaterialType: params.courseMaterialType,
    academicPeriod: params.academicPeriod,
  })
}

describe("Course Materials module integration (presigned flow)", () => {
  it("createUploadIntent + confirmUpload promotes object to course-materials/ key", async () => {
    const scope = createTestScope("cmmod_up")
    const { storage, courseMaterials } = setupModule()
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "CM" })
    const student = await seedStudent({
      scope,
      name: "Course Material Author",
    })

    const result = await createAndConfirm({
      storage,
      courseMaterials,
      student: { id: student.id, name: student.name },
      title: "CS Midterm 2024",
      courseId: academic.courseId,
      courseMaterialType: "exam",
      academicPeriod: "2024/2025 semester 1",
      fileName: "cs-midterm.pdf",
      mimeType: "application/pdf",
      data: Buffer.from("%PDF-1.4 midterm"),
    })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    trackCreatedCourseMaterial(result.data.id)

    expect(result.data.title).toBe("CS Midterm 2024")
    expect(result.data.filePath.startsWith("course-materials/")).toBe(true)
    expect(storage.has(result.data.filePath)).toBe(true)
  })

  it("confirmUpload rejects another Student's upload token with forbidden", async () => {
    const scope = createTestScope("cmmod_owner")
    const { storage, courseMaterials } = setupModule()
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "OW" })
    const alice = await seedStudent({ scope, label: "alice", name: "Alice" })
    const bob = await seedStudent({ scope, label: "bob", name: "Bob" })

    const intent = await courseMaterials.createUploadIntent({
      student: { id: alice.id, name: alice.name },
      title: "Alice Exam",
      courseId: academic.courseId,
      courseMaterialType: "exam",
      academicPeriod: "2024/2025 semester 1",
      fileName: "alice.pdf",
      mimeType: "application/pdf",
      fileSize: 16,
    })
    expect(intent.ok).toBe(true)
    if (!intent.ok) return

    const url = new URL(intent.data.uploadUrl, "http://localhost")
    const pendingKey = decodeURIComponent(
      url.pathname.replace("/fake-upload/", "")
    )
    storage.seed(pendingKey, Buffer.from("%PDF-1.4 1234567"), {
      contentType: "application/pdf",
    })

    const confirmAsBob = await courseMaterials.confirmUpload({
      student: { id: bob.id, name: bob.name },
      uploadToken: intent.data.uploadToken,
      title: "Alice Exam",
      courseId: academic.courseId,
      courseMaterialType: "exam",
      academicPeriod: "2024/2025 semester 1",
    })
    expect(confirmAsBob.ok).toBe(false)
    if (confirmAsBob.ok) return
    expect(confirmAsBob.error.code).toBe("forbidden")
  })

  it("createUploadIntent validates title, course, type, academic period, and file limits", async () => {
    const scope = createTestScope("cmmod_val")
    const { courseMaterials } = setupModule()
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "VL" })
    const student = await seedStudent({ scope })

    const badCases = [
      {
        title: "   ",
        courseId: academic.courseId,
        courseMaterialType: "exam",
        academicPeriod: "2024/2025 semester 1",
        fileName: "a.pdf",
        mimeType: "application/pdf",
        fileSize: 100,
      },
      {
        title: "No Course",
        courseId: scope.id("missing"),
        courseMaterialType: "exam",
        academicPeriod: "2024/2025 semester 1",
        fileName: "a.pdf",
        mimeType: "application/pdf",
        fileSize: 100,
      },
      {
        title: "Bad Type",
        courseId: academic.courseId,
        courseMaterialType: "invalid",
        academicPeriod: "2024/2025 semester 1",
        fileName: "a.pdf",
        mimeType: "application/pdf",
        fileSize: 100,
      },
      {
        title: "Bad Period",
        courseId: academic.courseId,
        courseMaterialType: "exam",
        academicPeriod: "invalid",
        fileName: "a.pdf",
        mimeType: "application/pdf",
        fileSize: 100,
      },
      {
        title: "Oversized",
        courseId: academic.courseId,
        courseMaterialType: "exam",
        academicPeriod: "2024/2025 semester 1",
        fileName: "a.pdf",
        mimeType: "application/pdf",
        fileSize: MAX_FILE_SIZE_BYTES + 1,
      },
      {
        title: "Image Rejected",
        courseId: academic.courseId,
        courseMaterialType: "notes",
        academicPeriod: "2024/2025 semester 1",
        fileName: "img.png",
        mimeType: "image/png",
        fileSize: 100,
      },
    ]

    for (const c of badCases) {
      const res = await courseMaterials.createUploadIntent({
        student: { id: student.id, name: student.name },
        ...c,
      })
      expect(res.ok, `expected failure for ${c.title}`).toBe(false)
      if (!res.ok) expect(res.error.code).toBe("validation")
    }
  })

  it("list, get, getPreviewUrl, and getDownloadUrl return expected results", async () => {
    const scope = createTestScope("cmmod_read")
    const { storage, courseMaterials } = setupModule()
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "RD" })
    const student = await seedStudent({ scope, name: "Reader Student" })

    const uploaded = await createAndConfirm({
      storage,
      courseMaterials,
      student: { id: student.id, name: student.name },
      title: "Read Flow Exam",
      courseId: academic.courseId,
      courseMaterialType: "exam",
      academicPeriod: "2024/2025 semester 1",
      fileName: "read.pdf",
      mimeType: "application/pdf",
      data: Buffer.from("%PDF-1.4 read test"),
    })
    expect(uploaded.ok).toBe(true)
    if (!uploaded.ok) return
    trackCreatedCourseMaterial(uploaded.data.id)

    const listRes = await courseMaterials.list({
      courseId: academic.courseId,
      courseMaterialType: "exam",
    })
    expect(listRes.ok).toBe(true)
    if (listRes.ok) {
      expect(listRes.data.items.map((r) => r.title)).toContain("Read Flow Exam")
    }

    const detailRes = await courseMaterials.get(uploaded.data.id)
    expect(detailRes.ok).toBe(true)
    if (detailRes.ok) {
      expect(detailRes.data.studentName).toBe("Reader Student")
    }

    const previewRes = await courseMaterials.getPreviewUrl(uploaded.data.id)
    expect(previewRes.ok).toBe(true)
    if (previewRes.ok) {
      expect(previewRes.data.url).toContain("disposition=inline")
    }

    const downloadRes = await courseMaterials.getDownloadUrl(uploaded.data.id)
    expect(downloadRes.ok).toBe(true)
    if (downloadRes.ok) {
      expect(downloadRes.data.url).toContain("disposition=attachment")
    }
  })
})
