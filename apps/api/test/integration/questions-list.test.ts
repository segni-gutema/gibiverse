import { describe, expect, it } from "vitest"
import { app } from "../../src/app.js"
import {
  createTestScope,
  seedCourse,
  seedDepartment,
  seedQuestion,
  seedStudent,
  seedUniversity,
} from "./fixtures.js"

type ListedQuestion = {
  id: string
  title: string
  body: string
  createdAt: string
  courseId: string
  courseCode: string
  courseName: string
  studentId: string
  studentName: string
  voteScore: number
  answerCount: number
}

async function seedQuestionListFixtures(prefix: string) {
  const scope = createTestScope(prefix)
  const uni = await seedUniversity({
    scope,
    name: `Question List Uni ${scope.suffix}`,
  })
  const dept = await seedDepartment({
    scope,
    universityId: uni.id,
    name: `Question List Dept ${scope.suffix}`,
  })
  const otherDept = await seedDepartment({
    scope,
    label: "other_dept",
    universityId: uni.id,
    name: `Other Dept ${scope.suffix}`,
  })
  const courseCs = await seedCourse({
    scope,
    label: "cs",
    universityId: uni.id,
    departmentId: dept.id,
    name: "Algorithms",
    codeTag: "QC",
  })
  const courseMath = await seedCourse({
    scope,
    label: "math",
    universityId: uni.id,
    departmentId: otherDept.id,
    name: "Linear Algebra",
    codeTag: "QM",
  })
  const student = await seedStudent({
    scope,
    name: "List Student",
  })

  const baseTime = Date.now()
  const voted = await seedQuestion({
    scope,
    label: "voted",
    title: "Most voted Question",
    body: "Has the highest Vote score.",
    courseId: courseCs.id,
    userId: student.id,
    voteScore: 10,
    answerCount: 2,
    createdAt: new Date(baseTime - 60_000),
  })
  const unanswered = await seedQuestion({
    scope,
    label: "unanswered",
    title: "Unanswered Question",
    body: "No Answers yet.",
    courseId: courseCs.id,
    userId: student.id,
    voteScore: 1,
    answerCount: 0,
    createdAt: new Date(baseTime - 30_000),
  })
  const newest = await seedQuestion({
    scope,
    label: "newest",
    title: "Newest Question",
    body: "Posted most recently.",
    courseId: courseCs.id,
    userId: student.id,
    voteScore: 0,
    answerCount: 3,
    createdAt: new Date(baseTime),
  })
  const math = await seedQuestion({
    scope,
    label: "math_q",
    title: "Math Question",
    body: "About eigenvalues.",
    courseId: courseMath.id,
    userId: student.id,
    voteScore: 5,
    answerCount: 1,
    createdAt: new Date(baseTime - 10_000),
  })

  return {
    dept,
    otherDept,
    courseCs,
    courseMath,
    student,
    voted,
    unanswered,
    newest,
    math,
  }
}

describe("Questions listing API integration", () => {
  it("GET /api/questions returns catalog fields for each Question", async () => {
    const f = await seedQuestionListFixtures("ql_fields")

    const res = await app.request(
      `/api/questions?courseId=${encodeURIComponent(f.courseCs.id)}`
    )
    expect(res.status).toBe(200)
    const rows = (await res.json()) as ListedQuestion[]
    const match = rows.find((row) => row.id === f.newest.id)
    expect(match).toBeDefined()
    expect(match?.title).toBe("Newest Question")
    expect(match?.courseCode).toBe(f.courseCs.code)
    expect(match?.courseName).toBe("Algorithms")
    expect(match?.studentId).toBe(f.student.id)
    expect(match?.studentName).toBe("List Student")
    expect(match?.voteScore).toBe(0)
    expect(match?.answerCount).toBe(3)
  })

  it("GET /api/questions sorts by newest by default", async () => {
    const f = await seedQuestionListFixtures("ql_newest")

    const res = await app.request(
      `/api/questions?courseId=${encodeURIComponent(f.courseCs.id)}`
    )
    expect(res.status).toBe(200)
    const rows = (await res.json()) as ListedQuestion[]
    expect(rows.map((row) => row.id)).toEqual([
      f.newest.id,
      f.unanswered.id,
      f.voted.id,
    ])
  })

  it("GET /api/questions sorts by most_voted", async () => {
    const f = await seedQuestionListFixtures("ql_most_voted")

    const res = await app.request(
      `/api/questions?courseId=${encodeURIComponent(f.courseCs.id)}&sort=most_voted`
    )
    expect(res.status).toBe(200)
    const rows = (await res.json()) as ListedQuestion[]
    expect(rows.map((row) => row.id)).toEqual([
      f.voted.id,
      f.unanswered.id,
      f.newest.id,
    ])
  })

  it("GET /api/questions sorts unanswered first", async () => {
    const f = await seedQuestionListFixtures("ql_unanswered")

    const res = await app.request(
      `/api/questions?courseId=${encodeURIComponent(f.courseCs.id)}&sort=unanswered`
    )
    expect(res.status).toBe(200)
    const rows = (await res.json()) as ListedQuestion[]
    expect(rows[0]?.id).toBe(f.unanswered.id)
    expect(rows.every((row) => row.courseId === f.courseCs.id)).toBe(true)
  })

  it("GET /api/questions filters by courseId", async () => {
    const f = await seedQuestionListFixtures("ql_course")

    const res = await app.request(
      `/api/questions?courseId=${encodeURIComponent(f.courseMath.id)}`
    )
    expect(res.status).toBe(200)
    const rows = (await res.json()) as ListedQuestion[]
    expect(rows).toHaveLength(1)
    expect(rows[0]?.id).toBe(f.math.id)
    expect(rows[0]?.courseCode).toBe(f.courseMath.code)
  })

  it("GET /api/questions filters by departmentId", async () => {
    const f = await seedQuestionListFixtures("ql_dept")

    const res = await app.request(
      `/api/questions?departmentId=${encodeURIComponent(f.otherDept.id)}`
    )
    expect(res.status).toBe(200)
    const rows = (await res.json()) as ListedQuestion[]
    expect(rows).toHaveLength(1)
    expect(rows[0]?.id).toBe(f.math.id)
  })

  it("GET /api/questions rejects invalid sort", async () => {
    const res = await app.request("/api/questions?sort=popular")
    expect(res.status).toBe(400)
    const payload = (await res.json()) as { error: string }
    expect(payload.error).toMatch(/sort/i)
  })

  it("GET /api/questions defaults empty sort to newest", async () => {
    const res = await app.request("/api/questions?sort=")
    expect(res.status).toBe(200)
    const rows = (await res.json()) as ListedQuestion[]
    expect(Array.isArray(rows)).toBe(true)
  })
})
