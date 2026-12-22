import { describe, expect, it } from "vitest"
import { app } from "../../src/app.js"
import {
  createTestScope,
  seedCourse,
  seedCourseMaterial,
  seedDepartment,
  seedQuestion,
  seedStudent,
  seedUniversity,
} from "./fixtures.js"

type CourseCatalogResponseItem = {
  id: string
  name: string
  code: string
  universityId: string
  universityName: string
  departmentId: string
  departmentName: string
  materialsCount: number
  questionsCount: number
}

async function seedCatalogFixture() {
  const scope = createTestScope("courses")
  const author = await seedStudent({
    scope,
    label: "author",
    name: `Test Author ${scope.suffix}`,
  })
  const uniA = await seedUniversity({
    scope,
    label: "uni_a",
    name: `University A ${scope.suffix}`,
  })
  const uniB = await seedUniversity({
    scope,
    label: "uni_b",
    name: `University B ${scope.suffix}`,
  })
  const deptA1 = await seedDepartment({
    scope,
    label: "dept_a1",
    universityId: uniA.id,
    name: `Dept A1 ${scope.suffix}`,
  })
  const deptA2 = await seedDepartment({
    scope,
    label: "dept_a2",
    universityId: uniA.id,
    name: `Dept A2 ${scope.suffix}`,
  })
  const deptB1 = await seedDepartment({
    scope,
    label: "dept_b1",
    universityId: uniB.id,
    name: `Dept B1 ${scope.suffix}`,
  })
  const course1 = await seedCourse({
    scope,
    label: "c1",
    name: `Algorithms ${scope.suffix}`,
    codeTag: "C1",
    universityId: uniA.id,
    departmentId: deptA1.id,
  })
  const course2 = await seedCourse({
    scope,
    label: "c2",
    name: `Databases ${scope.suffix}`,
    codeTag: "C2",
    universityId: uniA.id,
    departmentId: deptA2.id,
  })
  const course3 = await seedCourse({
    scope,
    label: "c3",
    name: `Physics ${scope.suffix}`,
    codeTag: "C3",
    universityId: uniB.id,
    departmentId: deptB1.id,
  })

  const mat1 = await seedCourseMaterial({
    scope,
    label: "mat1",
    title: "Lecture Notes 1",
    courseId: course1.id,
    userId: author.id,
    courseMaterialType: "notes",
    fileName: "notes1.pdf",
    fileSize: 1024,
  })
  const mat2 = await seedCourseMaterial({
    scope,
    label: "mat2",
    title: "Lecture Slides 2",
    courseId: course1.id,
    userId: author.id,
    courseMaterialType: "slides",
    fileName: "slides2.pdf",
    fileSize: 2048,
  })

  const q1 = await seedQuestion({
    scope,
    label: "q1",
    title: "How does binary search work?",
    body: "Explanation needed for asymptotic complexity.",
    courseId: course1.id,
    userId: author.id,
  })
  await seedQuestion({
    scope,
    label: "q2",
    title: "What is B-tree indexing?",
    body: "Details about database index structures.",
    courseId: course2.id,
    userId: author.id,
  })
  await seedQuestion({
    scope,
    label: "q3",
    title: "What is 3NF normalization?",
    body: "Third normal form questions.",
    courseId: course2.id,
    userId: author.id,
  })
  await seedQuestion({
    scope,
    label: "q4",
    title: "What is ACID consistency?",
    body: "Isolation levels and locks.",
    courseId: course2.id,
    userId: author.id,
  })

  return {
    scope,
    uniA,
    uniB,
    deptA1,
    deptA2,
    deptB1,
    course1,
    course2,
    course3,
    mat1,
    mat2,
    q1,
  }
}

describe("Courses API integration", () => {
  it("GET /api/courses returns course catalog items with joined names and aggregated counts", async () => {
    const f = await seedCatalogFixture()
    const res = await app.request("/api/courses")
    expect(res.status).toBe(200)
    const body = (await res.json()) as CourseCatalogResponseItem[]
    expect(Array.isArray(body)).toBe(true)

    const item1 = body.find((c) => c.id === f.course1.id)
    expect(item1).toBeDefined()
    expect(item1?.name).toBe(f.course1.name)
    expect(item1?.code).toBe(f.course1.code)
    expect(item1?.universityId).toBe(f.uniA.id)
    expect(item1?.universityName).toBe(f.uniA.name)
    expect(item1?.departmentId).toBe(f.deptA1.id)
    expect(item1?.departmentName).toBe(f.deptA1.name)
    expect(item1?.materialsCount).toBe(2)
    expect(item1?.questionsCount).toBe(1)

    const item2 = body.find((c) => c.id === f.course2.id)
    expect(item2).toBeDefined()
    expect(item2?.universityName).toBe(f.uniA.name)
    expect(item2?.departmentName).toBe(f.deptA2.name)
    expect(item2?.materialsCount).toBe(0)
    expect(item2?.questionsCount).toBe(3)

    const item3 = body.find((c) => c.id === f.course3.id)
    expect(item3).toBeDefined()
    expect(item3?.universityName).toBe(f.uniB.name)
    expect(item3?.departmentName).toBe(f.deptB1.name)
    expect(item3?.materialsCount).toBe(0)
    expect(item3?.questionsCount).toBe(0)
  })

  it("GET /api/courses?universityId=... filters courses by university", async () => {
    const f = await seedCatalogFixture()
    const res = await app.request(`/api/courses?universityId=${f.uniA.id}`)
    expect(res.status).toBe(200)
    const body = (await res.json()) as CourseCatalogResponseItem[]

    expect(body.some((c) => c.id === f.course1.id)).toBe(true)
    expect(body.some((c) => c.id === f.course2.id)).toBe(true)
    expect(body.some((c) => c.id === f.course3.id)).toBe(false)
    expect(body.every((c) => c.universityId === f.uniA.id)).toBe(true)
  })

  it("GET /api/courses?departmentId=... filters courses by department", async () => {
    const f = await seedCatalogFixture()
    const res = await app.request(`/api/courses?departmentId=${f.deptA1.id}`)
    expect(res.status).toBe(200)
    const body = (await res.json()) as CourseCatalogResponseItem[]

    expect(body.some((c) => c.id === f.course1.id)).toBe(true)
    expect(body.some((c) => c.id === f.course2.id)).toBe(false)
    expect(body.some((c) => c.id === f.course3.id)).toBe(false)
    expect(body.every((c) => c.departmentId === f.deptA1.id)).toBe(true)
  })

  it("GET /api/courses?universityId=...&departmentId=... filters by both", async () => {
    const f = await seedCatalogFixture()
    const res = await app.request(
      `/api/courses?universityId=${f.uniA.id}&departmentId=${f.deptA2.id}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as CourseCatalogResponseItem[]

    expect(body.some((c) => c.id === f.course2.id)).toBe(true)
    expect(body.some((c) => c.id === f.course1.id)).toBe(false)
    expect(body.some((c) => c.id === f.course3.id)).toBe(false)
    expect(
      body.every(
        (c) => c.universityId === f.uniA.id && c.departmentId === f.deptA2.id
      )
    ).toBe(true)
  })

  it("GET /api/courses/:id returns 404 for non-existent course", async () => {
    const res = await app.request("/api/courses/non_existent_course_123")
    expect(res.status).toBe(404)
    const body = (await res.json()) as { error: string }
    expect(body.error).toBeTruthy()
  })

  it("GET /api/courses/:id returns course details with scoped materials and questions", async () => {
    const f = await seedCatalogFixture()
    const res = await app.request(`/api/courses/${f.course1.id}`)
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      id: string
      name: string
      code: string
      universityId: string
      universityName: string
      departmentId: string
      departmentName: string
      materialsCount: number
      questionsCount: number
      materials: Array<{
        id: string
        title: string
        courseMaterialType: string
      }>
      questions: Array<{ id: string; title: string; answerCount: number }>
    }

    expect(body.id).toBe(f.course1.id)
    expect(body.code).toBe(f.course1.code)
    expect(body.universityName).toBe(f.uniA.name)
    expect(body.departmentName).toBe(f.deptA1.name)
    expect(body.materialsCount).toBe(2)
    expect(body.questionsCount).toBe(1)

    expect(body.materials).toHaveLength(2)
    expect(body.materials.some((m) => m.id === f.mat1.id)).toBe(true)
    expect(body.materials.some((m) => m.id === f.mat2.id)).toBe(true)

    expect(body.questions).toHaveLength(1)
    expect(body.questions[0]?.id).toBe(f.q1.id)
  })
})
