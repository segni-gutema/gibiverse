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

type OverviewResponse = {
  stats: {
    totalCourseMaterials: number
    totalQuestions: number
    activeCourses: number
  }
  recentCourseMaterials: Array<{
    id: string
    title: string
    courseMaterialType: string
    year?: number
    semester?: string
    academicPeriod?: string
    createdAt: string
    courseId: string
    courseCode: string
    courseName: string
    universityId: string
    universityName: string
    departmentId: string
  }>
  recentQuestions: Array<{
    id: string
    title: string
    body: string
    createdAt: string
    courseId: string
    courseCode: string
    courseName: string
    studentId: string
    studentName: string
    answerCount: number
  }>
}

describe("Overview API integration", () => {
  it("GET /api/overview returns the expected stats shape and feed arrays", async () => {
    const res = await app.request("/api/overview")
    expect(res.status).toBe(200)
    const data = (await res.json()) as OverviewResponse

    expect(typeof data.stats.totalCourseMaterials).toBe("number")
    expect(typeof data.stats.totalQuestions).toBe("number")
    expect(typeof data.stats.activeCourses).toBe("number")
    expect(Array.isArray(data.recentCourseMaterials)).toBe(true)
    expect(Array.isArray(data.recentQuestions)).toBe(true)
  })

  it("GET /api/overview returns aggregated platform statistics and recent feeds", async () => {
    const scope = createTestScope("ov")
    const uni = await seedUniversity({
      scope,
      label: "uni1",
      name: `Overview University ${scope.suffix}`,
    })
    const uni2 = await seedUniversity({
      scope,
      label: "uni2",
      name: `Overview University Two ${scope.suffix}`,
    })
    const dept = await seedDepartment({
      scope,
      label: "dept1",
      universityId: uni.id,
      name: `Overview Department ${scope.suffix}`,
    })
    const dept2 = await seedDepartment({
      scope,
      label: "dept2",
      universityId: uni2.id,
      name: `Overview Department Two ${scope.suffix}`,
    })
    const courseActive1 = await seedCourse({
      scope,
      label: "act1",
      name: "Algorithms and Data Structures",
      codeTag: "CS",
      universityId: uni.id,
      departmentId: dept.id,
    })
    const courseActive2 = await seedCourse({
      scope,
      label: "act2",
      name: "Linear Algebra",
      codeTag: "MA",
      universityId: uni2.id,
      departmentId: dept2.id,
    })
    await seedCourse({
      scope,
      label: "inact",
      name: "Empty Course",
      codeTag: "EC",
      universityId: uni.id,
      departmentId: dept.id,
    })
    const student = await seedStudent({
      scope,
      name: "Alex Learner",
    })

    // Capture baseline before inserting activity fixtures
    const initialRes = await app.request("/api/overview")
    expect(initialRes.status).toBe(200)
    const initialData = (await initialRes.json()) as OverviewResponse

    const prevResCount = initialData.stats.totalCourseMaterials
    const prevQCount = initialData.stats.totalQuestions
    const prevActiveCourses = initialData.stats.activeCourses

    const futureBase = Date.now() + 60_000
    const resource1 = await seedCourseMaterial({
      scope,
      label: "res1",
      title: "Algorithms Midterm 2024",
      courseMaterialType: "exam",
      academicPeriod: "2024/2025 semester 1",
      fileName: "midterm.pdf",
      fileSize: 1024,
      courseId: courseActive1.id,
      userId: student.id,
      createdAt: new Date(futureBase + 1_000),
    })
    const resource2 = await seedCourseMaterial({
      scope,
      label: "res2",
      title: "Algorithms Lecture 1 Notes",
      courseMaterialType: "notes",
      academicPeriod: "2024/2025 semester 1",
      fileName: "notes.pdf",
      fileSize: 2048,
      courseId: courseActive2.id,
      userId: student.id,
      createdAt: new Date(futureBase + 2_000),
    })
    const question1 = await seedQuestion({
      scope,
      label: "q1",
      title: "How to diagonalize a 3x3 symmetric matrix?",
      body: "Can someone walk through finding the orthonormal basis of eigenvectors?",
      courseId: courseActive2.id,
      userId: student.id,
      createdAt: new Date(futureBase + 3_000),
    })

    const updatedRes = await app.request("/api/overview")
    expect(updatedRes.status).toBe(200)
    const updatedData = (await updatedRes.json()) as OverviewResponse

    expect(updatedData.stats.totalCourseMaterials).toBeGreaterThanOrEqual(2)
    expect(updatedData.stats.totalQuestions).toBeGreaterThanOrEqual(1)
    expect(updatedData.stats.activeCourses).toBeGreaterThanOrEqual(2)
    expect(prevResCount).toBeGreaterThanOrEqual(0)
    expect(prevQCount).toBeGreaterThanOrEqual(0)
    expect(prevActiveCourses).toBeGreaterThanOrEqual(0)

    const foundRes1 = updatedData.recentCourseMaterials.find(
      (r) => r.id === resource1.id
    )
    expect(foundRes1).toBeDefined()
    expect(foundRes1?.universityId).toBe(uni.id)
    expect(foundRes1?.universityName).toBe(uni.name)
    expect(foundRes1?.departmentId).toBe(dept.id)

    const foundRes2 = updatedData.recentCourseMaterials.find(
      (r) => r.id === resource2.id
    )
    expect(foundRes2).toBeDefined()
    expect(foundRes2?.title).toBe("Algorithms Lecture 1 Notes")
    expect(foundRes2?.courseCode).toBe(courseActive2.code)
    expect(foundRes2?.courseMaterialType).toBe("notes")
    expect(foundRes2?.academicPeriod).toBe("2024/2025 semester 1")
    expect(foundRes2?.universityId).toBe(uni2.id)
    expect(foundRes2?.universityName).toBe(uni2.name)
    expect(foundRes2?.departmentId).toBe(dept2.id)

    const foundQ1 = updatedData.recentQuestions.find(
      (q) => q.id === question1.id
    )
    expect(foundQ1).toBeDefined()
    expect(foundQ1?.title).toBe("How to diagonalize a 3x3 symmetric matrix?")
    expect(foundQ1?.courseCode).toBe(courseActive2.code)
    expect(foundQ1?.studentName).toBe("Alex Learner")
    expect(foundQ1?.answerCount).toBe(0)
  })

  it("GET /api/overview orders recentQuestions by createdAt DESC, id DESC", async () => {
    const scope = createTestScope("ov_order")
    const uni = await seedUniversity({ scope })
    const dept = await seedDepartment({ scope, universityId: uni.id })
    const crs = await seedCourse({
      scope,
      universityId: uni.id,
      departmentId: dept.id,
      codeTag: "OO",
    })
    const student = await seedStudent({ scope })

    // Far future timestamps so these appear at the top of recentQuestions
    const tiedTime = new Date("2099-01-01T00:00:00.000Z")
    const newerTime = new Date("2099-01-02T00:00:00.000Z")

    const qA = await seedQuestion({
      scope,
      courseId: crs.id,
      userId: student.id,
      label: "a_tied",
      title: "Tied Question A",
      createdAt: tiedTime,
    })
    const qB = await seedQuestion({
      scope,
      courseId: crs.id,
      userId: student.id,
      label: "z_tied",
      title: "Tied Question Z",
      createdAt: tiedTime,
    })
    const qNewer = await seedQuestion({
      scope,
      courseId: crs.id,
      userId: student.id,
      label: "newer",
      title: "Newest Question",
      createdAt: newerTime,
    })

    const res = await app.request("/api/overview")
    expect(res.status).toBe(200)
    const data = (await res.json()) as OverviewResponse

    const orderedIds = data.recentQuestions
      .map((q) => q.id)
      .filter((id) => id === qA.id || id === qB.id || id === qNewer.id)

    const expectedTied = [qA.id, qB.id].sort((x, y) => (x < y ? 1 : -1))
    expect(orderedIds).toEqual([qNewer.id, ...expectedTied])
  })
})
