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

type SearchResponse = {
  query: string
  type: string
  counts: {
    all: number
    courseMaterials: number
    questions: number
    courses: number
  }
  courseMaterials: Array<{
    id: string
    title: string
    courseCode: string
    academicPeriod?: string
    courseMaterialType?: string
  }>
  questions: Array<{
    id: string
    title: string
    body: string
    courseCode: string
  }>
  courses: Array<{
    id: string
    name: string
    code: string
    universityId: string
    materialsCount: number
    questionsCount: number
  }>
}

async function seedSearchFixture(prefix: string) {
  const scope = createTestScope(prefix)
  const token = scope.suffix.replaceAll("_", "")
  const uni = await seedUniversity({
    scope,
    name: `Search University ${scope.suffix}`,
  })
  const dept = await seedDepartment({
    scope,
    universityId: uni.id,
    name: `Search Department ${scope.suffix}`,
  })
  const courseCs = await seedCourse({
    scope,
    universityId: uni.id,
    departmentId: dept.id,
    label: "cs",
    name: `Quantum Systems ${token}`,
    codeTag: "QS",
  })
  const courseMath = await seedCourse({
    scope,
    universityId: uni.id,
    departmentId: dept.id,
    label: "math",
    name: `Matrix Algebra ${token}`,
    codeTag: "MA",
  })
  const student = await seedStudent({ scope, name: "Search Student" })

  const materialCs = await seedCourseMaterial({
    scope,
    courseId: courseCs.id,
    userId: student.id,
    label: "mat_cs",
    title: `Quantum Computing Guide ${token}`,
    courseMaterialType: "notes",
    academicPeriod: "2024/2025 semester 1",
  })
  const materialMath = await seedCourseMaterial({
    scope,
    courseId: courseMath.id,
    userId: student.id,
    label: "mat_math",
    title: `Matrix Decomposition Review ${token}`,
    courseMaterialType: "exam",
    academicPeriod: "2024/2025 semester 2",
  })
  const questionCs = await seedQuestion({
    scope,
    courseId: courseCs.id,
    userId: student.id,
    label: "q_cs",
    title: `How does quantum entanglement scale ${token}?`,
    body: "Working through EPR state calculations",
    voteScore: 4,
    answerCount: 1,
  })
  const questionMath = await seedQuestion({
    scope,
    courseId: courseMath.id,
    userId: student.id,
    label: "q_math",
    title: "Gram-Schmidt orthogonalization confusion",
    body: `Need clarification on normalising eigenvectors ${token}`,
    voteScore: 2,
    answerCount: 0,
  })

  return {
    scope,
    token,
    uni,
    dept,
    courseCs,
    courseMath,
    student,
    materialCs,
    materialMath,
    questionCs,
    questionMath,
  }
}

describe("Search HTTP integration", () => {
  it("GET /api/search returns 400 for invalid type", async () => {
    const res = await app.request("/api/search?q=test&type=invalid")
    expect(res.status).toBe(400)
    const body = (await res.json()) as { error: string }
    expect(body.error).toBe("Invalid search type")
  })

  it("GET /api/search with empty query returns 0 counts and empty results", async () => {
    const res = await app.request("/api/search?q=")
    expect(res.status).toBe(200)
    const body = (await res.json()) as SearchResponse
    expect(body.query).toBe("")
    expect(body.type).toBe("all")
    expect(body.counts).toEqual({
      all: 0,
      courseMaterials: 0,
      questions: 0,
      courses: 0,
    })
    expect(body.courseMaterials).toEqual([])
    expect(body.questions).toEqual([])
    expect(body.courses).toEqual([])
  })

  it("GET /api/search matches Course Material title and Question body case-insensitively", async () => {
    const fx = await seedSearchFixture("srch_case")

    const matRes = await app.request(
      `/api/search?q=${encodeURIComponent(`QUANTUM COMPUTING GUIDE ${fx.token.toUpperCase()}`)}`
    )
    expect(matRes.status).toBe(200)
    const matBody = (await matRes.json()) as SearchResponse
    expect(matBody.counts.courseMaterials).toBe(1)
    expect(matBody.courseMaterials[0]?.id).toBe(fx.materialCs.id)

    const qRes = await app.request(
      `/api/search?q=${encodeURIComponent(`NoRmAlIsInG EiGeNvEcToRs ${fx.token.toUpperCase()}`)}`
    )
    expect(qRes.status).toBe(200)
    const qBody = (await qRes.json()) as SearchResponse
    expect(qBody.counts.questions).toBe(1)
    expect(qBody.questions[0]?.id).toBe(fx.questionMath.id)
  })

  it("GET /api/search matches Course code for Course Materials, Questions, and Courses", async () => {
    const fx = await seedSearchFixture("srch_code")

    const res = await app.request(
      `/api/search?q=${encodeURIComponent(fx.courseCs.code.toLowerCase())}`
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as SearchResponse
    expect(body.counts.all).toBe(3)
    expect(body.counts.courseMaterials).toBe(1)
    expect(body.counts.questions).toBe(1)
    expect(body.counts.courses).toBe(1)
    expect(body.courseMaterials[0]?.id).toBe(fx.materialCs.id)
    expect(body.questions[0]?.id).toBe(fx.questionCs.id)
    expect(body.courses[0]?.id).toBe(fx.courseCs.id)
    expect(body.courses[0]?.materialsCount).toBe(1)
    expect(body.courses[0]?.questionsCount).toBe(1)
  })

  it("GET /api/search filters by search type: all, courses, course-materials, and questions", async () => {
    const fx = await seedSearchFixture("srch_type")
    const q = encodeURIComponent(`quantum ${fx.token}`)

    const allRes = await app.request(
      `/api/search?q=${fx.courseCs.code}&type=all`
    )
    expect(allRes.status).toBe(200)
    const allBody = (await allRes.json()) as SearchResponse
    expect(allBody.counts.courseMaterials).toBe(1)
    expect(allBody.counts.questions).toBe(1)
    expect(allBody.counts.courses).toBe(1)
    expect(allBody.counts.all).toBe(3)
    expect(allBody.courseMaterials).toHaveLength(1)
    expect(allBody.questions).toHaveLength(1)
    expect(allBody.courses).toHaveLength(1)

    const cRes = await app.request(
      `/api/search?q=${fx.courseCs.code}&type=courses`
    )
    expect(cRes.status).toBe(200)
    const cBody = (await cRes.json()) as SearchResponse
    expect(cBody.type).toBe("courses")
    expect(cBody.counts.courses).toBe(1)
    expect(cBody.counts.courseMaterials).toBe(1)
    expect(cBody.counts.questions).toBe(1)
    expect(cBody.courses).toHaveLength(1)
    expect(cBody.courses[0]?.id).toBe(fx.courseCs.id)
    expect(cBody.courseMaterials).toHaveLength(0)
    expect(cBody.questions).toHaveLength(0)

    const matRes = await app.request(
      `/api/search?q=${fx.courseCs.code}&type=course-materials`
    )
    expect(matRes.status).toBe(200)
    const matBody = (await matRes.json()) as SearchResponse
    expect(matBody.type).toBe("course-materials")
    expect(matBody.counts.courseMaterials).toBe(1)
    expect(matBody.courseMaterials).toHaveLength(1)
    expect(matBody.questions).toHaveLength(0)
    expect(matBody.courses).toHaveLength(0)

    const qRes = await app.request(
      `/api/search?q=${fx.courseCs.code}&type=questions`
    )
    expect(qRes.status).toBe(200)
    const qBody = (await qRes.json()) as SearchResponse
    expect(qBody.type).toBe("questions")
    expect(qBody.counts.questions).toBe(1)
    expect(qBody.questions).toHaveLength(1)
    expect(qBody.courseMaterials).toHaveLength(0)
    expect(qBody.courses).toHaveLength(0)

    // Ensure non-matching token returns empty arrays
    const noneRes = await app.request(`/api/search?q=${q}_nomatch`)
    expect(noneRes.status).toBe(200)
    const noneBody = (await noneRes.json()) as SearchResponse
    expect(noneBody.counts.all).toBe(0)
  })

  it("GET /api/search applies tab-specific filters and ignores them on type=all", async () => {
    const fx = await seedSearchFixture("srch_filters")
    const code = encodeURIComponent(fx.courseCs.code)

    const notesRes = await app.request(
      `/api/search?q=${code}&type=course-materials&courseMaterialType=notes`
    )
    expect(notesRes.status).toBe(200)
    const notesBody = (await notesRes.json()) as SearchResponse
    expect(notesBody.courseMaterials).toHaveLength(1)

    const examRes = await app.request(
      `/api/search?q=${code}&type=course-materials&courseMaterialType=exam`
    )
    expect(examRes.status).toBe(200)
    const examBody = (await examRes.json()) as SearchResponse
    expect(examBody.courseMaterials).toHaveLength(0)

    const uniMatchRes = await app.request(
      `/api/search?q=${code}&type=courses&universityId=${encodeURIComponent(fx.uni.id)}`
    )
    expect(uniMatchRes.status).toBe(200)
    const uniMatchBody = (await uniMatchRes.json()) as SearchResponse
    expect(uniMatchBody.courses).toHaveLength(1)

    const uniOtherRes = await app.request(
      `/api/search?q=${code}&type=courses&universityId=non_existent_uni`
    )
    expect(uniOtherRes.status).toBe(200)
    const uniOtherBody = (await uniOtherRes.json()) as SearchResponse
    expect(uniOtherBody.courses).toHaveLength(0)

    const unansweredRes = await app.request(
      `/api/search?q=${code}&type=questions&sort=unanswered`
    )
    expect(unansweredRes.status).toBe(200)
    const unansweredBody = (await unansweredRes.json()) as SearchResponse
    expect(unansweredBody.questions).toHaveLength(1)
    expect(unansweredBody.questions[0]?.id).toBe(fx.questionCs.id)

    const qaSortRes = await app.request(
      `/api/search?q=${code}&type=courses&sort=qa-desc`
    )
    expect(qaSortRes.status).toBe(200)
    const qaSortBody = (await qaSortRes.json()) as SearchResponse
    expect(qaSortBody.courses).toHaveLength(1)

    const allWithFilterRes = await app.request(
      `/api/search?q=${code}&type=all&courseMaterialType=exam`
    )
    expect(allWithFilterRes.status).toBe(200)
    const allWithFilterBody = (await allWithFilterRes.json()) as SearchResponse
    expect(allWithFilterBody.courseMaterials).toHaveLength(1)
  })

  it("GET /api/search handles special-character queries safely without 500 errors", async () => {
    const scope = createTestScope("srch_special")
    const uni = await seedUniversity({ scope })
    const dept = await seedDepartment({ scope, universityId: uni.id })
    const crs = await seedCourse({
      scope,
      universityId: uni.id,
      departmentId: dept.id,
      name: `C++ & Algorithms (100%_test) ${scope.suffix}`,
      codeTag: "SP",
    })
    const student = await seedStudent({ scope })
    await seedCourseMaterial({
      scope,
      courseId: crs.id,
      userId: student.id,
      title: `O(n log n) 'Quotes' & "Dbl" ${scope.suffix}`,
    })
    await seedQuestion({
      scope,
      courseId: crs.id,
      userId: student.id,
      title: `Why does SELECT * FROM users; fail? ${scope.suffix}`,
      body: "Testing \\ backslash, % wildcard, _ underscore, and [brackets]",
    })

    const specialQueries = [
      "%",
      "_",
      "'' OR '1'='1",
      '"; DROP TABLE users; --',
      "\\",
      "O(n log n)",
      "C++ & Algorithms",
      "[brackets]+(parens)",
      "100%_test",
      "unicode αβγ ∑",
    ]

    for (const q of specialQueries) {
      const res = await app.request(`/api/search?q=${encodeURIComponent(q)}`)
      expect(res.status).toBe(200)
      const body = (await res.json()) as SearchResponse
      expect(body.counts.all).toBe(
        body.counts.courseMaterials +
          body.counts.questions +
          body.counts.courses
      )
      expect(Array.isArray(body.courseMaterials)).toBe(true)
      expect(Array.isArray(body.questions)).toBe(true)
      expect(Array.isArray(body.courses)).toBe(true)
    }
  })
})
