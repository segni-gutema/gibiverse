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

type CourseCatalogEnvelope = {
  items: CourseCatalogResponseItem[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  hasMore: boolean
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
    name: "Algorithms",
    codeTag: "C1",
    universityId: uniA.id,
    departmentId: deptA1.id,
  })
  const course2 = await seedCourse({
    scope,
    label: "c2",
    name: "Databases",
    codeTag: "C2",
    universityId: uniA.id,
    departmentId: deptA2.id,
  })
  const course3 = await seedCourse({
    scope,
    label: "c3",
    name: "Physics",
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
    const res = await app.request(`/api/courses?universityId=${f.uniA.id}`)
    expect(res.status).toBe(200)
    const envelope = (await res.json()) as CourseCatalogEnvelope
    expect(envelope).toMatchObject({
      page: 1,
      pageSize: 18,
      total: 2,
      totalPages: 1,
      hasMore: false,
    })
    const body = envelope.items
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

    const uniBRes = await app.request(`/api/courses?universityId=${f.uniB.id}`)
    expect(uniBRes.status).toBe(200)
    const uniBEnvelope = (await uniBRes.json()) as CourseCatalogEnvelope
    const item3 = uniBEnvelope.items.find((c) => c.id === f.course3.id)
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
    const envelope = (await res.json()) as CourseCatalogEnvelope
    const body = envelope.items
    expect(envelope.total).toBe(2)

    expect(body.some((c) => c.id === f.course1.id)).toBe(true)
    expect(body.some((c) => c.id === f.course2.id)).toBe(true)
    expect(body.some((c) => c.id === f.course3.id)).toBe(false)
    expect(body.every((c) => c.universityId === f.uniA.id)).toBe(true)
  })

  it("GET /api/courses?departmentId=... filters courses by department", async () => {
    const f = await seedCatalogFixture()
    const res = await app.request(`/api/courses?departmentId=${f.deptA1.id}`)
    expect(res.status).toBe(200)
    const envelope = (await res.json()) as CourseCatalogEnvelope
    const body = envelope.items
    expect(envelope.total).toBe(1)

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
    const envelope = (await res.json()) as CourseCatalogEnvelope
    const body = envelope.items
    expect(envelope.total).toBe(1)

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

  it("GET /api/courses/:id returns trimmed Course metadata and counts only", async () => {
    const f = await seedCatalogFixture()
    const res = await app.request(`/api/courses/${f.course1.id}`)
    expect(res.status).toBe(200)
    const body = (await res.json()) as CourseCatalogResponseItem & {
      materials?: unknown
      questions?: unknown
    }

    expect(body.id).toBe(f.course1.id)
    expect(body.code).toBe(f.course1.code)
    expect(body.universityName).toBe(f.uniA.name)
    expect(body.departmentName).toBe(f.deptA1.name)
    expect(body.materialsCount).toBe(2)
    expect(body.questionsCount).toBe(1)
    expect(body.materials).toBeUndefined()
    expect(body.questions).toBeUndefined()
  })

  it("GET /api/courses supports q with FTS, prefix, relevance default, and trigram fallback", async () => {
    const f = await seedCatalogFixture()

    const ftsRes = await app.request(
      `/api/courses?q=algorithms&universityId=${f.uniA.id}`
    )
    expect(ftsRes.status).toBe(200)
    const ftsBody = (await ftsRes.json()) as CourseCatalogEnvelope
    expect(ftsBody.items.map((c) => c.id)).toContain(f.course1.id)
    expect(ftsBody.items[0]?.id).toBe(f.course1.id)

    const prefixRes = await app.request(
      `/api/courses?q=c3&universityId=${f.uniB.id}`
    )
    const prefixBody = (await prefixRes.json()) as CourseCatalogEnvelope
    expect(prefixBody.items.some((c) => c.id === f.course3.id)).toBe(true)

    const fuzzyRes = await app.request(
      `/api/courses?q=algorythms&universityId=${f.uniA.id}`
    )
    expect(fuzzyRes.status).toBe(200)
    const fuzzyBody = (await fuzzyRes.json()) as CourseCatalogEnvelope
    expect(fuzzyBody.items.some((c) => c.id === f.course1.id)).toBe(true)

    const filteredRes = await app.request(
      `/api/courses?q=algorithms&universityId=${f.uniB.id}`
    )
    const filteredBody = (await filteredRes.json()) as CourseCatalogEnvelope
    expect(filteredBody.items).toHaveLength(0)
    expect(filteredBody.total).toBe(0)
  })

  it("GET /api/courses supports sort options and bounded offset pagination", async () => {
    const f = await seedCatalogFixture()

    const materialsRes = await app.request(
      `/api/courses?universityId=${f.uniA.id}&sort=materials-desc&pageSize=1`
    )
    const materialsBody = (await materialsRes.json()) as CourseCatalogEnvelope
    expect(materialsBody.page).toBe(1)
    expect(materialsBody.pageSize).toBe(1)
    expect(materialsBody.total).toBe(2)
    expect(materialsBody.totalPages).toBe(2)
    expect(materialsBody.hasMore).toBe(true)
    expect(materialsBody.items).toHaveLength(1)
    expect(materialsBody.items[0]?.id).toBe(f.course1.id)

    const page2Res = await app.request(
      `/api/courses?universityId=${f.uniA.id}&sort=materials-desc&pageSize=1&page=2`
    )
    const page2Body = (await page2Res.json()) as CourseCatalogEnvelope
    expect(page2Body.page).toBe(2)
    expect(page2Body.hasMore).toBe(false)
    expect(page2Body.items).toHaveLength(1)
    expect(page2Body.items[0]?.id).toBe(f.course2.id)

    const qaRes = await app.request(
      `/api/courses?universityId=${f.uniA.id}&sort=qa-desc`
    )
    const qaBody = (await qaRes.json()) as CourseCatalogEnvelope
    expect(qaBody.items[0]?.id).toBe(f.course2.id)

    const relevanceRes = await app.request(
      `/api/courses?q=databases&sort=relevance&universityId=${f.uniA.id}`
    )
    const relevanceBody = (await relevanceRes.json()) as CourseCatalogEnvelope
    expect(relevanceBody.items[0]?.id).toBe(f.course2.id)

    const invalidRes = await app.request("/api/courses?page=101")
    expect(invalidRes.status).toBe(400)
    const invalidSizeRes = await app.request("/api/courses?pageSize=51")
    expect(invalidSizeRes.status).toBe(400)
  })
})
