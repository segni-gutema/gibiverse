import { describe, expect, it } from "vitest"
import { app } from "../../src/app.js"
import {
  createTestScope,
  seedCourse,
  seedCourseMaterial,
  seedDepartment,
  seedStudent,
  seedUniversity,
} from "./fixtures.js"

type ListedCourseMaterial = {
  id: string
  title: string
  courseMaterialType: string
  academicPeriod: string
  createdAt: string
  courseId: string
  courseCode: string
  courseName: string
  universityId: string
  universityName: string
  departmentId: string
}

type KeysetResponse<T> = {
  items: T[]
  nextCursor: string | null
  hasMore: boolean
}

async function seedCatalogFixture(prefix: string) {
  const scope = createTestScope(prefix)
  const uni1 = await seedUniversity({
    scope,
    label: "uni1",
    name: `List Uni ${scope.suffix}`,
  })
  const uni2 = await seedUniversity({
    scope,
    label: "uni2",
    name: `List Uni Two ${scope.suffix}`,
  })
  const deptCs = await seedDepartment({
    scope,
    universityId: uni1.id,
    label: "dept_cs",
    name: `CS ${scope.suffix}`,
  })
  const deptMath = await seedDepartment({
    scope,
    universityId: uni1.id,
    label: "dept_math",
    name: `Math ${scope.suffix}`,
  })
  const deptPhys = await seedDepartment({
    scope,
    universityId: uni2.id,
    label: "dept_phys",
    name: `Physics ${scope.suffix}`,
  })
  const courseCs = await seedCourse({
    scope,
    universityId: uni1.id,
    departmentId: deptCs.id,
    label: "course_cs",
    name: "Algorithms",
    codeTag: "LC",
  })
  const courseMath = await seedCourse({
    scope,
    universityId: uni1.id,
    departmentId: deptMath.id,
    label: "course_math",
    name: "Linear Algebra",
    codeTag: "LM",
  })
  const coursePhys = await seedCourse({
    scope,
    universityId: uni2.id,
    departmentId: deptPhys.id,
    label: "course_phys",
    name: "Mechanics",
    codeTag: "LP",
  })
  const student = await seedStudent({ scope, name: "List Student" })

  const base = Date.now()
  const exam = await seedCourseMaterial({
    scope,
    courseId: courseCs.id,
    userId: student.id,
    label: "exam",
    title: "CS Midterm",
    courseMaterialType: "exam",
    academicPeriod: "2024/2025 semester 1",
    fileName: "stub.pdf",
    createdAt: new Date(base - 30_000),
  })
  const notes = await seedCourseMaterial({
    scope,
    courseId: courseCs.id,
    userId: student.id,
    label: "notes",
    title: "CS Lecture Notes",
    courseMaterialType: "notes",
    academicPeriod: "2024/2025 semester 2",
    fileName: "notes.pdf",
    createdAt: new Date(base - 20_000),
  })
  const mathExam = await seedCourseMaterial({
    scope,
    courseId: courseMath.id,
    userId: student.id,
    label: "math_exam",
    title: "Math Final",
    courseMaterialType: "exam",
    academicPeriod: "2023/2024 summer",
    fileName: "math.pdf",
    createdAt: new Date(base - 10_000),
  })
  const physExam = await seedCourseMaterial({
    scope,
    courseId: coursePhys.id,
    userId: student.id,
    label: "phys_exam",
    title: "Physics Quiz",
    courseMaterialType: "exam",
    academicPeriod: "2024/2025 semester 1",
    fileName: "phys.pdf",
    createdAt: new Date(base),
  })

  return {
    uni1,
    uni2,
    deptCs,
    deptMath,
    deptPhys,
    courseCs,
    courseMath,
    coursePhys,
    student,
    exam,
    notes,
    mathExam,
    physExam,
  }
}

describe("Course Materials listing integration", () => {
  it("GET /api/course-materials returns keyset envelope with catalog fields", async () => {
    const fx = await seedCatalogFixture("cmlist_all")

    const res = await app.request(
      `/api/course-materials?universityId=${encodeURIComponent(fx.uni1.id)}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as KeysetResponse<ListedCourseMaterial>
    expect(Array.isArray(body.items)).toBe(true)
    expect(body.hasMore).toBe(false)
    expect(body.nextCursor).toBeNull()

    const match = body.items.find((row) => row.id === fx.exam.id)
    expect(match).toBeDefined()
    expect(match?.title).toBe("CS Midterm")
    expect(match?.courseMaterialType).toBe("exam")
    expect(match?.academicPeriod).toBe("2024/2025 semester 1")
    expect(match?.courseId).toBe(fx.courseCs.id)
    expect(match?.courseCode).toBe(fx.courseCs.code)
    expect(match?.courseName).toBe("Algorithms")
    expect(match?.universityId).toBe(fx.uni1.id)
    expect(match?.universityName).toBe(fx.uni1.name)
    expect(match?.departmentId).toBe(fx.deptCs.id)
    expect(typeof match?.createdAt).toBe("string")
    expect(match?.createdAt.length).toBeGreaterThan(0)
  })

  it("GET /api/course-materials filters by universityId", async () => {
    const fx = await seedCatalogFixture("cmlist_uni")

    const res = await app.request(
      `/api/course-materials?universityId=${encodeURIComponent(fx.uni1.id)}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as KeysetResponse<ListedCourseMaterial>
    const ids = body.items.map((row) => row.id)
    expect(ids).toContain(fx.exam.id)
    expect(ids).toContain(fx.notes.id)
    expect(ids).toContain(fx.mathExam.id)
    expect(body.items.every((row) => row.universityId === fx.uni1.id)).toBe(
      true
    )
  })

  it("GET /api/course-materials filters by courseMaterialType", async () => {
    const fx = await seedCatalogFixture("cmlist_type")

    const res = await app.request(
      `/api/course-materials?courseMaterialType=notes&universityId=${encodeURIComponent(fx.uni1.id)}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as KeysetResponse<ListedCourseMaterial>
    const ids = body.items.map((row) => row.id)
    expect(ids).toContain(fx.notes.id)
    expect(ids).not.toContain(fx.exam.id)
    expect(ids).not.toContain(fx.mathExam.id)
    expect(body.items.every((row) => row.courseMaterialType === "notes")).toBe(
      true
    )
  })

  it("GET /api/course-materials filters by departmentId", async () => {
    const fx = await seedCatalogFixture("cmlist_dept")

    const res = await app.request(
      `/api/course-materials?departmentId=${encodeURIComponent(fx.deptMath.id)}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as KeysetResponse<ListedCourseMaterial>
    const ids = body.items.map((row) => row.id)
    expect(ids).toContain(fx.mathExam.id)
    expect(ids).not.toContain(fx.exam.id)
    expect(ids).not.toContain(fx.notes.id)
    expect(body.items.every((row) => row.departmentId === fx.deptMath.id)).toBe(
      true
    )
  })

  it("GET /api/course-materials filters by courseId", async () => {
    const fx = await seedCatalogFixture("cmlist_course")

    const res = await app.request(
      `/api/course-materials?courseId=${encodeURIComponent(fx.courseCs.id)}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as KeysetResponse<ListedCourseMaterial>
    const ids = body.items.map((row) => row.id)
    expect(ids).toContain(fx.exam.id)
    expect(ids).toContain(fx.notes.id)
    expect(ids).not.toContain(fx.mathExam.id)
    expect(body.items.every((row) => row.courseId === fx.courseCs.id)).toBe(
      true
    )
  })

  it("GET /api/course-materials returns empty keyset envelope when filter combo matches nothing", async () => {
    const fx = await seedCatalogFixture("cmlist_empty")

    const res = await app.request(
      `/api/course-materials?courseMaterialType=exam&departmentId=${encodeURIComponent(fx.deptCs.id)}&courseId=${encodeURIComponent(fx.courseMath.id)}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as KeysetResponse<ListedCourseMaterial>
    expect(body).toEqual({ items: [], nextCursor: null, hasMore: false })
  })

  it("GET /api/course-materials paginates with keyset cursor in newest and oldest order", async () => {
    const fx = await seedCatalogFixture("cmlist_keyset")

    const page1Res = await app.request(
      `/api/course-materials?universityId=${encodeURIComponent(fx.uni1.id)}&limit=2&sort=newest`
    )
    expect(page1Res.status).toBe(200)
    const page1 =
      (await page1Res.json()) as KeysetResponse<ListedCourseMaterial>
    expect(page1.items.map((i) => i.id)).toEqual([fx.mathExam.id, fx.notes.id])
    expect(page1.hasMore).toBe(true)
    expect(typeof page1.nextCursor).toBe("string")

    const page2Res = await app.request(
      `/api/course-materials?universityId=${encodeURIComponent(fx.uni1.id)}&limit=2&sort=newest&cursor=${encodeURIComponent(page1.nextCursor!)}`
    )
    expect(page2Res.status).toBe(200)
    const page2 =
      (await page2Res.json()) as KeysetResponse<ListedCourseMaterial>
    expect(page2.items.map((i) => i.id)).toEqual([fx.exam.id])
    expect(page2.hasMore).toBe(false)
    expect(page2.nextCursor).toBeNull()

    const oldest1Res = await app.request(
      `/api/course-materials?universityId=${encodeURIComponent(fx.uni1.id)}&limit=2&sort=oldest`
    )
    const oldest1 =
      (await oldest1Res.json()) as KeysetResponse<ListedCourseMaterial>
    expect(oldest1.items.map((i) => i.id)).toEqual([fx.exam.id, fx.notes.id])
    expect(oldest1.hasMore).toBe(true)

    const oldest2Res = await app.request(
      `/api/course-materials?universityId=${encodeURIComponent(fx.uni1.id)}&limit=2&sort=oldest&cursor=${encodeURIComponent(oldest1.nextCursor!)}`
    )
    const oldest2 =
      (await oldest2Res.json()) as KeysetResponse<ListedCourseMaterial>
    expect(oldest2.items.map((i) => i.id)).toEqual([fx.mathExam.id])
    expect(oldest2.hasMore).toBe(false)
    expect(oldest2.nextCursor).toBeNull()
  })

  it("GET /api/course-materials breaks createdAt ties deterministically by id", async () => {
    const scope = createTestScope("cmlist_tie")
    const uni = await seedUniversity({ scope, name: `Tie Uni ${scope.suffix}` })
    const dept = await seedDepartment({
      scope,
      universityId: uni.id,
      name: `Tie Dept ${scope.suffix}`,
    })
    const crs = await seedCourse({
      scope,
      universityId: uni.id,
      departmentId: dept.id,
      name: "Tie Course",
      codeTag: "CT",
    })
    const student = await seedStudent({ scope, name: "Tie Student" })
    const sameTime = new Date("2026-12-01T12:00:00.000Z")

    const a = await seedCourseMaterial({
      scope,
      courseId: crs.id,
      userId: student.id,
      label: "tie_a",
      title: "Tie A",
      courseMaterialType: "notes",
      academicPeriod: "2025/2026 semester 1",
      fileName: "a.pdf",
      createdAt: sameTime,
    })
    const b = await seedCourseMaterial({
      scope,
      courseId: crs.id,
      userId: student.id,
      label: "tie_b",
      title: "Tie B",
      courseMaterialType: "notes",
      academicPeriod: "2025/2026 semester 1",
      fileName: "b.pdf",
      createdAt: sameTime,
    })

    const expectedDesc = [a.id, b.id].sort().reverse()
    const p1 = (await (
      await app.request(
        `/api/course-materials?courseId=${encodeURIComponent(crs.id)}&limit=1`
      )
    ).json()) as KeysetResponse<ListedCourseMaterial>
    const p2 = (await (
      await app.request(
        `/api/course-materials?courseId=${encodeURIComponent(crs.id)}&limit=1&cursor=${encodeURIComponent(p1.nextCursor!)}`
      )
    ).json()) as KeysetResponse<ListedCourseMaterial>

    expect([p1.items[0]?.id, p2.items[0]?.id]).toEqual(expectedDesc)
    expect(p1.hasMore).toBe(true)
    expect(p2.hasMore).toBe(false)
  })

  it("GET /api/course-materials rejects malformed cursor with 400 Invalid cursor", async () => {
    const res = await app.request("/api/course-materials?cursor=not-a-cursor")
    expect(res.status).toBe(400)
    const body = (await res.json()) as { error: string }
    expect(body.error).toBe("Invalid cursor")
  })

  it("GET /api/course-materials rejects invalid courseMaterialType, sort, and limit", async () => {
    const badType = await app.request(
      "/api/course-materials?courseMaterialType=handout"
    )
    expect(badType.status).toBe(400)
    expect(((await badType.json()) as { error: string }).error).toMatch(
      /course material type/i
    )

    const badSort = await app.request("/api/course-materials?sort=popular")
    expect(badSort.status).toBe(400)

    const badLimit = await app.request("/api/course-materials?limit=51")
    expect(badLimit.status).toBe(400)
  })
})
