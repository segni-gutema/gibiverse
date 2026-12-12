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

  const exam = await seedCourseMaterial({
    scope,
    courseId: courseCs.id,
    userId: student.id,
    label: "exam",
    title: "CS Midterm",
    courseMaterialType: "exam",
    academicPeriod: "2024/2025 semester 1",
    fileName: "stub.pdf",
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
    exam,
    notes,
    mathExam,
    physExam,
  }
}

describe("Course Materials listing integration", () => {
  it("GET /api/course-materials lists catalog fields for each Course Material", async () => {
    const fx = await seedCatalogFixture("cmlist_all")

    const res = await app.request("/api/course-materials")
    expect(res.status).toBe(200)
    const body = (await res.json()) as ListedCourseMaterial[]
    expect(Array.isArray(body)).toBe(true)

    const match = body.find((row) => row.id === fx.exam.id)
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

    const secondUniMatch = body.find((row) => row.id === fx.physExam.id)
    expect(secondUniMatch).toBeDefined()
    expect(secondUniMatch?.universityId).toBe(fx.uni2.id)
    expect(secondUniMatch?.universityName).toBe(fx.uni2.name)
  })

  it("GET /api/course-materials filters by universityId", async () => {
    const fx = await seedCatalogFixture("cmlist_uni")

    const res = await app.request(
      `/api/course-materials?universityId=${encodeURIComponent(fx.uni1.id)}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as ListedCourseMaterial[]
    const ids = body.map((row) => row.id)
    expect(ids).toContain(fx.exam.id)
    expect(ids).toContain(fx.notes.id)
    expect(ids).toContain(fx.mathExam.id)
    expect(body.every((row) => row.universityId === fx.uni1.id)).toBe(true)
  })

  it("GET /api/course-materials filters by courseMaterialType", async () => {
    const fx = await seedCatalogFixture("cmlist_type")

    const res = await app.request(
      "/api/course-materials?courseMaterialType=notes"
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as ListedCourseMaterial[]
    const ids = body.map((row) => row.id)
    expect(ids).toContain(fx.notes.id)
    expect(ids).not.toContain(fx.exam.id)
    expect(ids).not.toContain(fx.mathExam.id)
    expect(body.every((row) => row.courseMaterialType === "notes")).toBe(true)
  })

  it("GET /api/course-materials filters by departmentId", async () => {
    const fx = await seedCatalogFixture("cmlist_dept")

    const res = await app.request(
      `/api/course-materials?departmentId=${encodeURIComponent(fx.deptMath.id)}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as ListedCourseMaterial[]
    const ids = body.map((row) => row.id)
    expect(ids).toContain(fx.mathExam.id)
    expect(ids).not.toContain(fx.exam.id)
    expect(ids).not.toContain(fx.notes.id)
    expect(body.every((row) => row.departmentId === fx.deptMath.id)).toBe(true)
  })

  it("GET /api/course-materials filters by courseId", async () => {
    const fx = await seedCatalogFixture("cmlist_course")

    const res = await app.request(
      `/api/course-materials?courseId=${encodeURIComponent(fx.courseCs.id)}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as ListedCourseMaterial[]
    const ids = body.map((row) => row.id)
    expect(ids).toContain(fx.exam.id)
    expect(ids).toContain(fx.notes.id)
    expect(ids).not.toContain(fx.mathExam.id)
    expect(body.every((row) => row.courseId === fx.courseCs.id)).toBe(true)
  })

  it("GET /api/course-materials returns empty list when filter combo matches nothing", async () => {
    const fx = await seedCatalogFixture("cmlist_empty")

    const res = await app.request(
      `/api/course-materials?courseMaterialType=exam&departmentId=${encodeURIComponent(fx.deptCs.id)}&courseId=${encodeURIComponent(fx.courseMath.id)}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as ListedCourseMaterial[]
    expect(body).toEqual([])
  })

  it("GET /api/course-materials applies courseMaterialType and departmentId together", async () => {
    const fx = await seedCatalogFixture("cmlist_combo")

    const res = await app.request(
      `/api/course-materials?courseMaterialType=exam&departmentId=${encodeURIComponent(fx.deptCs.id)}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as ListedCourseMaterial[]
    const ids = body.map((row) => row.id)
    expect(ids).toContain(fx.exam.id)
    expect(ids).not.toContain(fx.notes.id)
    expect(ids).not.toContain(fx.mathExam.id)
  })

  it("GET /api/course-materials rejects invalid courseMaterialType", async () => {
    const res = await app.request(
      "/api/course-materials?courseMaterialType=handout"
    )
    expect(res.status).toBe(400)
    const body = (await res.json()) as { error: string }
    expect(body.error).toMatch(/course material type/i)
  })
})
