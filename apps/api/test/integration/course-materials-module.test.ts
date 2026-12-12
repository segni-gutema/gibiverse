import { describe, expect, it } from "vitest"
import { MAX_FILE_SIZE_BYTES } from "@gibiverse/shared/types"
import db from "../../src/db/index.js"
import { courseMaterial } from "../../src/db/schema/course-material.js"
import { createCourseMaterials } from "../../src/modules/course-materials/index.js"
import {
  InMemoryStorage,
  pdfFile,
  trackCreatedCourseMaterial,
} from "./course-material-helpers.js"
import {
  createTestScope,
  seedAcademicHierarchy,
  seedStudent,
} from "./fixtures.js"

function setupModule() {
  const storage = new InMemoryStorage()
  const courseMaterials = createCourseMaterials({ db, storage })
  return { storage, courseMaterials }
}

describe("Course Materials module integration", () => {
  it("upload stores a Course Material under course-materials/ storage key", async () => {
    const scope = createTestScope("cmmod_up")
    const { storage, courseMaterials } = setupModule()
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "CM" })
    const student = await seedStudent({
      scope,
      name: "Course Material Author",
    })

    const result = await courseMaterials.upload({
      student: { id: student.id, name: student.name },
      title: "CS Midterm 2024",
      courseId: academic.courseId,
      courseMaterialType: "exam",
      academicPeriod: "2024/2025 semester 1",
      file: pdfFile({ name: "cs-midterm.pdf" }),
    })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    trackCreatedCourseMaterial(result.data.id)

    expect(result.data.title).toBe("CS Midterm 2024")
    expect(result.data.courseId).toBe(academic.courseId)
    expect(result.data.userId).toBe(student.id)
    expect(result.data.courseMaterialType).toBe("exam")
    expect(result.data.academicPeriod).toBe("2024/2025 semester 1")
    expect(result.data.fileName).toBe("cs-midterm.pdf")
    expect(result.data.filePath.startsWith("course-materials/")).toBe(true)
    expect(storage.has(result.data.filePath)).toBe(true)
  })

  it("upload rejects empty title", async () => {
    const scope = createTestScope("cmmod_title")
    const { courseMaterials } = setupModule()
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "CT" })
    const student = await seedStudent({ scope })

    const result = await courseMaterials.upload({
      student: { id: student.id, name: student.name },
      title: "   ",
      courseId: academic.courseId,
      courseMaterialType: "exam",
      academicPeriod: "2024/2025 semester 1",
      file: pdfFile(),
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe("validation")
    expect(result.error.message).toMatch(/title/i)
  })

  it("upload rejects unknown Course", async () => {
    const scope = createTestScope("cmmod_course")
    const { courseMaterials } = setupModule()
    const student = await seedStudent({ scope })

    const result = await courseMaterials.upload({
      student: { id: student.id, name: student.name },
      title: "CS Midterm",
      courseId: scope.id("nonexistent_course"),
      courseMaterialType: "exam",
      academicPeriod: "2024/2025 semester 1",
      file: pdfFile(),
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe("validation")
    expect(result.error.message).toMatch(/course/i)
  })

  it("upload rejects invalid Course Material Type", async () => {
    const scope = createTestScope("cmmod_type")
    const { courseMaterials } = setupModule()
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "CY" })
    const student = await seedStudent({ scope })

    const result = await courseMaterials.upload({
      student: { id: student.id, name: student.name },
      title: "CS Midterm",
      courseId: academic.courseId,
      courseMaterialType: "invalid-type",
      academicPeriod: "2024/2025 semester 1",
      file: pdfFile(),
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe("validation")
    expect(result.error.message).toMatch(/course material type/i)
  })

  it("upload rejects empty, oversized, and disallowed files", async () => {
    const scope = createTestScope("cmmod_file")
    const { courseMaterials } = setupModule()
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "CF" })
    const student = await seedStudent({ scope })

    const emptyRes = await courseMaterials.upload({
      student: { id: student.id, name: student.name },
      title: "Empty PDF",
      courseId: academic.courseId,
      courseMaterialType: "notes",
      academicPeriod: "2024/2025 semester 1",
      file: pdfFile({ name: "empty.pdf", size: 0, data: Buffer.alloc(0) }),
    })
    expect(emptyRes.ok).toBe(false)
    if (!emptyRes.ok) {
      expect(emptyRes.error.code).toBe("validation")
      expect(emptyRes.error.message).toMatch(/empty/i)
    }

    const bigRes = await courseMaterials.upload({
      student: { id: student.id, name: student.name },
      title: "Oversized PDF",
      courseId: academic.courseId,
      courseMaterialType: "slides",
      academicPeriod: "2024/2025 semester 1",
      file: pdfFile({
        name: "huge.pdf",
        size: MAX_FILE_SIZE_BYTES + 1,
        data: Buffer.from("%PDF-1.4"),
      }),
    })
    expect(bigRes.ok).toBe(false)
    if (!bigRes.ok) {
      expect(bigRes.error.code).toBe("validation")
      expect(bigRes.error.message).toMatch(/50\s*MB|exceeds|size/i)
    }

    const exeRes = await courseMaterials.upload({
      student: { id: student.id, name: student.name },
      title: "Executable file",
      courseId: academic.courseId,
      courseMaterialType: "other",
      academicPeriod: "2024/2025 semester 1",
      file: {
        name: "danger.exe",
        size: 1024,
        type: "application/x-msdownload",
        data: Buffer.from("MZ"),
      },
    })
    expect(exeRes.ok).toBe(false)
    if (!exeRes.ok) {
      expect(exeRes.error.code).toBe("validation")
      expect(exeRes.error.message).toMatch(/unsupported|format/i)
    }
  })

  it("upload rejects invalid Academic Period", async () => {
    const scope = createTestScope("cmmod_period")
    const { courseMaterials } = setupModule()
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "CP" })
    const student = await seedStudent({ scope })

    const result = await courseMaterials.upload({
      student: { id: student.id, name: student.name },
      title: "Old Exam",
      courseId: academic.courseId,
      courseMaterialType: "exam",
      academicPeriod: "invalid-period",
      file: pdfFile(),
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe("validation")
    expect(result.error.message).toMatch(/academic period/i)
  })

  it("list returns Course Materials and filters by Course and Course Material Type", async () => {
    const scope = createTestScope("cmmod_list")
    const { courseMaterials } = setupModule()
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "CL" })
    const student = await seedStudent({ scope })

    const up1 = await courseMaterials.upload({
      student: { id: student.id, name: student.name },
      title: "List Test Exam",
      courseId: academic.courseId,
      courseMaterialType: "exam",
      academicPeriod: "2024/2025 semester 1",
      file: pdfFile({ name: "exam1.pdf" }),
    })
    expect(up1.ok).toBe(true)
    if (up1.ok) trackCreatedCourseMaterial(up1.data.id)

    const up2 = await courseMaterials.upload({
      student: { id: student.id, name: student.name },
      title: "List Test Notes",
      courseId: academic.courseId,
      courseMaterialType: "notes",
      academicPeriod: "2024/2025 semester 1",
      file: pdfFile({ name: "notes1.pdf" }),
    })
    expect(up2.ok).toBe(true)
    if (up2.ok) trackCreatedCourseMaterial(up2.data.id)

    const listAll = await courseMaterials.list({ courseId: academic.courseId })
    expect(listAll.ok).toBe(true)
    if (!listAll.ok) return

    const titles = listAll.data.map((r) => r.title)
    expect(titles).toContain("List Test Exam")
    expect(titles).toContain("List Test Notes")

    const listExams = await courseMaterials.list({
      courseId: academic.courseId,
      courseMaterialType: "exam",
    })
    expect(listExams.ok).toBe(true)
    if (!listExams.ok) return
    expect(listExams.data.every((r) => r.courseMaterialType === "exam")).toBe(
      true
    )
    expect(listExams.data.map((r) => r.title)).toContain("List Test Exam")
    expect(listExams.data.map((r) => r.title)).not.toContain("List Test Notes")
  })

  it("list rejects invalid Course Material Type", async () => {
    const { courseMaterials } = setupModule()
    const result = await courseMaterials.list({
      courseMaterialType: "invalid-type",
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe("validation")
  })

  it("get returns Course Material detail with Course and Student", async () => {
    const scope = createTestScope("cmmod_get")
    const { courseMaterials } = setupModule()
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "CG" })
    const student = await seedStudent({
      scope,
      name: "Course Material Author",
    })

    const uploaded = await courseMaterials.upload({
      student: { id: student.id, name: student.name },
      title: "Get Detail Test",
      courseId: academic.courseId,
      courseMaterialType: "slides",
      academicPeriod: "2024/2025 semester 2",
      file: pdfFile({ name: "lecture01.pdf" }),
    })
    expect(uploaded.ok).toBe(true)
    if (!uploaded.ok) return
    trackCreatedCourseMaterial(uploaded.data.id)

    const detail = await courseMaterials.get(uploaded.data.id)
    expect(detail.ok).toBe(true)
    if (!detail.ok) return

    expect(detail.data.title).toBe("Get Detail Test")
    expect(detail.data.courseMaterialType).toBe("slides")
    expect(detail.data.academicPeriod).toBe("2024/2025 semester 2")
    expect(detail.data.courseId).toBe(academic.courseId)
    expect(detail.data.courseCode).toBe(academic.courseCode)
    expect(detail.data.studentId).toBe(student.id)
    expect(detail.data.studentName).toBe(student.name)
  })

  it("get returns not_found for unknown Course Material", async () => {
    const scope = createTestScope("cmmod_get404")
    const { courseMaterials } = setupModule()
    const result = await courseMaterials.get(scope.id("nonexistent"))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe("not_found")
  })

  it("stream returns file content from storage for course-materials/ path", async () => {
    const scope = createTestScope("cmmod_stream")
    const { courseMaterials } = setupModule()
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "CS" })
    const student = await seedStudent({ scope })

    const uploaded = await courseMaterials.upload({
      student: { id: student.id, name: student.name },
      title: "Stream Test Course Material",
      courseId: academic.courseId,
      courseMaterialType: "exam",
      academicPeriod: "2024/2025 semester 1",
      file: pdfFile({ name: "stream-test.pdf" }),
    })
    expect(uploaded.ok).toBe(true)
    if (!uploaded.ok) return
    trackCreatedCourseMaterial(uploaded.data.id)

    const result = await courseMaterials.stream(uploaded.data.id)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.data.contentType).toBe("application/pdf")
    expect(result.data.fileName).toBe("stream-test.pdf")
    expect(result.data.size).toBeGreaterThan(0)
    expect(result.data.stream).toBeInstanceOf(ReadableStream)
  })

  it("stream resolves existing legacy resources/ storage paths", async () => {
    const scope = createTestScope("cmmod_legacy")
    const { storage, courseMaterials } = setupModule()
    const academic = await seedAcademicHierarchy({ scope, courseCodeTag: "LR" })
    const student = await seedStudent({ scope })

    const legacyId = scope.id("legacy_res")
    const legacyPath = `resources/${legacyId}/legacy.pdf`
    const content = Buffer.from("%PDF-1.4 legacy resource content")
    await storage.put(legacyPath, content, {
      contentType: "application/pdf",
    })

    await db.insert(courseMaterial).values({
      id: legacyId,
      title: "Legacy Stored Resource",
      courseId: academic.courseId,
      userId: student.id,
      courseMaterialType: "notes",
      academicPeriod: "2023/2024 semester 1",
      filePath: legacyPath,
      fileName: "legacy.pdf",
      mimeType: "application/pdf",
      fileSize: content.length,
    })
    trackCreatedCourseMaterial(legacyId)

    const result = await courseMaterials.stream(legacyId)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.fileName).toBe("legacy.pdf")
    expect(result.data.size).toBe(content.length)
  })

  it("stream returns not_found for unknown Course Material", async () => {
    const scope = createTestScope("cmmod_stream404")
    const { courseMaterials } = setupModule()
    const result = await courseMaterials.stream(scope.id("nonexistent"))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe("not_found")
  })
})
