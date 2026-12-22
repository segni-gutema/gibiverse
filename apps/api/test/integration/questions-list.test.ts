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
  answerCount: number
}

type KeysetResponse<T> = {
  items: T[]
  nextCursor: string | null
  hasMore: boolean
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
  const oldest = await seedQuestion({
    scope,
    label: "oldest",
    title: "Oldest Question",
    body: "Posted earliest.",
    courseId: courseCs.id,
    userId: student.id,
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
    answerCount: 1,
    createdAt: new Date(baseTime - 10_000),
  })

  return {
    uni,
    dept,
    otherDept,
    courseCs,
    courseMath,
    student,
    oldest,
    unanswered,
    newest,
    math,
  }
}

describe("Questions listing API integration", () => {
  it("GET /api/questions returns keyset envelope with catalog fields", async () => {
    const f = await seedQuestionListFixtures("ql_fields")

    const res = await app.request(
      `/api/questions?courseId=${encodeURIComponent(f.courseCs.id)}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as KeysetResponse<ListedQuestion>
    expect(body.hasMore).toBe(false)
    expect(body.nextCursor).toBeNull()

    const match = body.items.find((row) => row.id === f.newest.id)
    expect(match).toBeDefined()
    expect(match?.title).toBe("Newest Question")
    expect(match?.courseCode).toBe(f.courseCs.code)
    expect(match?.courseName).toBe("Algorithms")
    expect(match?.studentId).toBe(f.student.id)
    expect(match?.studentName).toBe("List Student")
    expect("voteScore" in match!).toBe(false)
    expect("studentVote" in match!).toBe(false)
    expect(match?.answerCount).toBe(3)
  })

  it("GET /api/questions sorts by newest by default and oldest when requested", async () => {
    const f = await seedQuestionListFixtures("ql_sort")

    const newestRes = await app.request(
      `/api/questions?courseId=${encodeURIComponent(f.courseCs.id)}`
    )
    expect(newestRes.status).toBe(200)
    const newestBody =
      (await newestRes.json()) as KeysetResponse<ListedQuestion>
    expect(newestBody.items.map((row) => row.id)).toEqual([
      f.newest.id,
      f.unanswered.id,
      f.oldest.id,
    ])

    const oldestRes = await app.request(
      `/api/questions?courseId=${encodeURIComponent(f.courseCs.id)}&sort=oldest`
    )
    expect(oldestRes.status).toBe(200)
    const oldestBody =
      (await oldestRes.json()) as KeysetResponse<ListedQuestion>
    expect(oldestBody.items.map((row) => row.id)).toEqual([
      f.oldest.id,
      f.unanswered.id,
      f.newest.id,
    ])
  })

  it("GET /api/questions filters strictly to unanswered questions when unanswered=true", async () => {
    const f = await seedQuestionListFixtures("ql_unanswered_flag")

    const res = await app.request(
      `/api/questions?courseId=${encodeURIComponent(f.courseCs.id)}&unanswered=true`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as KeysetResponse<ListedQuestion>
    expect(body.items.map((row) => row.id)).toEqual([f.unanswered.id])
    expect(body.items.every((row) => row.answerCount === 0)).toBe(true)
  })

  it("GET /api/questions rejects deprecated sort=unanswered and sort=most_voted with 400", async () => {
    const resUnanswered = await app.request("/api/questions?sort=unanswered")
    expect(resUnanswered.status).toBe(400)
    expect(((await resUnanswered.json()) as { error: string }).error).toMatch(
      /sort/i
    )

    const resVoted = await app.request("/api/questions?sort=most_voted")
    expect(resVoted.status).toBe(400)
    expect(((await resVoted.json()) as { error: string }).error).toMatch(
      /sort/i
    )
  })

  it("GET /api/questions filters by universityId, courseId, and departmentId", async () => {
    const f = await seedQuestionListFixtures("ql_filters")

    const uniRes = await app.request(
      `/api/questions?universityId=${encodeURIComponent(f.uni.id)}`
    )
    const uniBody = (await uniRes.json()) as KeysetResponse<ListedQuestion>
    expect(uniBody.items.map((r) => r.id).sort()).toEqual(
      [f.newest.id, f.math.id, f.unanswered.id, f.oldest.id].sort()
    )

    const courseRes = await app.request(
      `/api/questions?courseId=${encodeURIComponent(f.courseMath.id)}`
    )
    const courseBody =
      (await courseRes.json()) as KeysetResponse<ListedQuestion>
    expect(courseBody.items).toHaveLength(1)
    expect(courseBody.items[0]?.id).toBe(f.math.id)
    expect(courseBody.items[0]?.courseCode).toBe(f.courseMath.code)

    const deptRes = await app.request(
      `/api/questions?departmentId=${encodeURIComponent(f.otherDept.id)}`
    )
    const deptBody = (await deptRes.json()) as KeysetResponse<ListedQuestion>
    expect(deptBody.items).toHaveLength(1)
    expect(deptBody.items[0]?.id).toBe(f.math.id)
  })

  it("GET /api/questions paginates with keyset cursor", async () => {
    const f = await seedQuestionListFixtures("ql_keyset")

    const p1Res = await app.request(
      `/api/questions?courseId=${encodeURIComponent(f.courseCs.id)}&limit=2`
    )
    const p1 = (await p1Res.json()) as KeysetResponse<ListedQuestion>
    expect(p1.items.map((i) => i.id)).toEqual([f.newest.id, f.unanswered.id])
    expect(p1.hasMore).toBe(true)
    expect(typeof p1.nextCursor).toBe("string")

    const p2Res = await app.request(
      `/api/questions?courseId=${encodeURIComponent(f.courseCs.id)}&limit=2&cursor=${encodeURIComponent(p1.nextCursor!)}`
    )
    const p2 = (await p2Res.json()) as KeysetResponse<ListedQuestion>
    expect(p2.items.map((i) => i.id)).toEqual([f.oldest.id])
    expect(p2.hasMore).toBe(false)
    expect(p2.nextCursor).toBeNull()
  })

  it("GET /api/questions rejects malformed cursor with 400 Invalid cursor", async () => {
    const res = await app.request("/api/questions?cursor=bad!cursor")
    expect(res.status).toBe(400)
    const body = (await res.json()) as { error: string }
    expect(body.error).toBe("Invalid cursor")
  })

  it("GET /api/questions rejects invalid sort and defaults empty sort to newest", async () => {
    const invalid = await app.request("/api/questions?sort=popular")
    expect(invalid.status).toBe(400)
    expect(((await invalid.json()) as { error: string }).error).toMatch(/sort/i)

    const empty = await app.request("/api/questions?sort=")
    expect(empty.status).toBe(200)
    const body = (await empty.json()) as KeysetResponse<ListedQuestion>
    expect(Array.isArray(body.items)).toBe(true)
  })
})
