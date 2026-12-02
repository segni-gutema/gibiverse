import test, { after, before } from "node:test"
import assert from "node:assert/strict"
import { eq } from "drizzle-orm"
import db from "../src/db/index.js"
import { courseMaterial } from "../src/db/schema/course-material.js"
import { createCourseMaterials } from "../src/modules/course-materials/index.js"
import {
  InMemoryStorage,
  createTestScope,
  seedAcademicHierarchy,
  seedStudent,
  type SeededAcademicHierarchy,
  type SeededStudent,
} from "./fixtures.js"

// ---------------------------------------------------------------------------
// Test fixtures
// ---------------------------------------------------------------------------

const scope = createTestScope("cmmod")
let academic: SeededAcademicHierarchy
let seededStudent: SeededStudent
let courseId: string
let student: { id: string; name: string }

const storage = new InMemoryStorage()
const courseMaterials = createCourseMaterials({ db, storage })
const createdMaterialIds: string[] = []

function pdfFile(
  name = "midterm.pdf",
  size?: number
): {
  name: string
  size: number
  type: string
  data: Buffer
} {
  const data = Buffer.from("%PDF-1.4 test content")
  return {
    name,
    size: size ?? data.byteLength,
    type: "application/pdf",
    data,
  }
}

before(async () => {
  academic = await seedAcademicHierarchy({
    scope,
    universityName: `CmModule Uni ${scope.suffix}`,
    departmentName: `CmModule Dept ${scope.suffix}`,
    courseName: "CmModule Course",
    courseCodeTag: "CM",
  })
  courseId = academic.courseId
  seededStudent = await seedStudent({
    scope,
    label: "cmmod",
    name: "Course Material Author",
  })
  student = { id: seededStudent.id, name: seededStudent.name }
})

after(async () => {
  for (const id of createdMaterialIds) {
    await db.delete(courseMaterial).where(eq(courseMaterial.id, id))
  }
  await seededStudent.cleanup()
  await academic.cleanup()
})

// ---------------------------------------------------------------------------
// upload
// ---------------------------------------------------------------------------

test("upload stores a Course Material for a Course under course-materials/ storage key", async () => {
  const result = await courseMaterials.upload({
    student,
    title: "CS Midterm 2024",
    courseId,
    courseMaterialType: "exam",
    academicPeriod: "2024/2025 semester 1",
    file: pdfFile("cs-midterm.pdf"),
  })

  assert.equal(result.ok, true)
  if (!result.ok) return
  createdMaterialIds.push(result.data.id)

  assert.equal(result.data.title, "CS Midterm 2024")
  assert.equal(result.data.courseId, courseId)
  assert.equal(result.data.userId, student.id)
  assert.equal(result.data.courseMaterialType, "exam")
  assert.equal(result.data.academicPeriod, "2024/2025 semester 1")
  assert.equal(result.data.fileName, "cs-midterm.pdf")
  assert.ok(result.data.filePath.startsWith("course-materials/"))
  assert.ok(storage.has(result.data.filePath))
})

test("upload rejects empty title", async () => {
  const result = await courseMaterials.upload({
    student,
    title: "   ",
    courseId,
    courseMaterialType: "exam",
    academicPeriod: "2024/2025 semester 1",
    file: pdfFile(),
  })

  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.error.code, "validation")
  assert.match(result.error.message, /title/i)
})

test("upload rejects unknown Course", async () => {
  const result = await courseMaterials.upload({
    student,
    title: "CS Midterm",
    courseId: "nonexistent_course",
    courseMaterialType: "exam",
    academicPeriod: "2024/2025 semester 1",
    file: pdfFile(),
  })

  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.error.code, "validation")
  assert.match(result.error.message, /course/i)
})

test("upload rejects invalid Course Material Type", async () => {
  const result = await courseMaterials.upload({
    student,
    title: "CS Midterm",
    courseId,
    courseMaterialType: "invalid-type",
    academicPeriod: "2024/2025 semester 1",
    file: pdfFile(),
  })

  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.error.code, "validation")
  assert.match(result.error.message, /course material type/i)
})

test("upload rejects invalid file extension", async () => {
  const result = await courseMaterials.upload({
    student,
    title: "Executable file",
    courseId,
    courseMaterialType: "other",
    academicPeriod: "2024/2025 semester 1",
    file: {
      name: "danger.exe",
      size: 1024,
      type: "application/x-msdownload",
      data: Buffer.from("MZ"),
    },
  })

  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.error.code, "validation")
})

test("upload rejects invalid academic period", async () => {
  const result = await courseMaterials.upload({
    student,
    title: "Old Exam",
    courseId,
    courseMaterialType: "exam",
    academicPeriod: "invalid-period",
    file: pdfFile(),
  })

  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.error.code, "validation")
  assert.match(result.error.message, /academic period/i)
})

// ---------------------------------------------------------------------------
// list
// ---------------------------------------------------------------------------

test("list returns Course Materials and filters by Course", async () => {
  const up1 = await courseMaterials.upload({
    student,
    title: "List Test Exam",
    courseId,
    courseMaterialType: "exam",
    academicPeriod: "2024/2025 semester 1",
    file: pdfFile("exam1.pdf"),
  })
  assert.equal(up1.ok, true)
  if (up1.ok) createdMaterialIds.push(up1.data.id)

  const up2 = await courseMaterials.upload({
    student,
    title: "List Test Notes",
    courseId,
    courseMaterialType: "notes",
    academicPeriod: "2024/2025 semester 1",
    file: pdfFile("notes1.pdf"),
  })
  assert.equal(up2.ok, true)
  if (up2.ok) createdMaterialIds.push(up2.data.id)

  const listAll = await courseMaterials.list({ courseId })
  assert.equal(listAll.ok, true)
  if (!listAll.ok) return

  const titles = listAll.data.map((r) => r.title)
  assert.ok(titles.includes("List Test Exam"))
  assert.ok(titles.includes("List Test Notes"))

  const listExams = await courseMaterials.list({
    courseId,
    courseMaterialType: "exam",
  })
  assert.equal(listExams.ok, true)
  if (!listExams.ok) return
  assert.ok(listExams.data.every((r) => r.courseMaterialType === "exam"))
})

test("list rejects invalid Course Material Type", async () => {
  const result = await courseMaterials.list({
    courseMaterialType: "invalid-type",
  })
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.error.code, "validation")
})

// ---------------------------------------------------------------------------
// get
// ---------------------------------------------------------------------------

test("get returns Course Material detail with Course and Student", async () => {
  const uploaded = await courseMaterials.upload({
    student,
    title: "Get Detail Test",
    courseId,
    courseMaterialType: "slides",
    academicPeriod: "2024/2025 semester 2",
    file: pdfFile("lecture01.pdf"),
  })
  assert.equal(uploaded.ok, true)
  if (!uploaded.ok) return
  createdMaterialIds.push(uploaded.data.id)

  const detail = await courseMaterials.get(uploaded.data.id)
  assert.equal(detail.ok, true)
  if (!detail.ok) return

  assert.equal(detail.data.title, "Get Detail Test")
  assert.equal(detail.data.courseMaterialType, "slides")
  assert.equal(detail.data.academicPeriod, "2024/2025 semester 2")
  assert.equal(detail.data.courseId, courseId)
  assert.equal(detail.data.courseCode, academic.courseCode)
  assert.equal(detail.data.studentId, student.id)
  assert.equal(detail.data.studentName, student.name)
})

test("get returns not_found for unknown Course Material", async () => {
  const result = await courseMaterials.get("nonexistent_id")
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.error.code, "not_found")
})

// ---------------------------------------------------------------------------
// stream
// ---------------------------------------------------------------------------

test("stream returns file content from storage for new course-materials path", async () => {
  const uploaded = await courseMaterials.upload({
    student,
    title: "Stream Test Course Material",
    courseId,
    courseMaterialType: "exam",
    academicPeriod: "2024/2025 semester 1",
    file: pdfFile("stream-test.pdf"),
  })
  assert.equal(uploaded.ok, true)
  if (!uploaded.ok) return
  createdMaterialIds.push(uploaded.data.id)

  const result = await courseMaterials.stream(uploaded.data.id)
  assert.equal(result.ok, true)
  if (!result.ok) return

  assert.equal(result.data.contentType, "application/pdf")
  assert.equal(result.data.fileName, "stream-test.pdf")
  assert.ok(result.data.size > 0)
  assert.ok(result.data.stream instanceof ReadableStream)
})

test("stream resolves existing legacy resources/ storage paths with zero data loss", async () => {
  // Directly insert a record pointing to a legacy resources/{id}/... path
  const legacyId = `legacy_res_${scope.suffix}`
  const legacyPath = `resources/${legacyId}/legacy.pdf`
  const content = Buffer.from("%PDF-1.4 legacy resource content")
  await storage.put(legacyPath, content, {
    contentType: "application/pdf",
  })

  await db.insert(courseMaterial).values({
    id: legacyId,
    title: "Legacy Stored Resource",
    courseId,
    userId: student.id,
    courseMaterialType: "notes",
    academicPeriod: "2023/2024 semester 1",
    filePath: legacyPath,
    fileName: "legacy.pdf",
    mimeType: "application/pdf",
    fileSize: content.length,
  })
  createdMaterialIds.push(legacyId)

  // Verify stream retrieves content from the legacy path seamlessly
  const result = await courseMaterials.stream(legacyId)
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.data.fileName, "legacy.pdf")
  assert.equal(result.data.size, content.length)
})

test("stream returns not_found for unknown Course Material", async () => {
  const result = await courseMaterials.stream("nonexistent_id")
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.error.code, "not_found")
})
