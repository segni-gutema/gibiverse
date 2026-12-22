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
  matchMode: "fts" | "fuzzy"
  counts: {
    all: number
    courseMaterials: number
    questions: number
    courses: number
  } | null
  pagination: {
    page: number
    pageSize: number
    total: number
    totalPages: number
    hasMore: boolean
    isTotalCapped: boolean
  } | null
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
    answerCount: 1,
  })
  const questionMath = await seedQuestion({
    scope,
    courseId: courseMath.id,
    userId: student.id,
    label: "q_math",
    title: "Gram-Schmidt orthogonalization confusion",
    body: `Need clarification on normalising eigenvectors ${token}`,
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
  it("GET /api/search returns 400 for invalid type, page > 100, pageSize > 50, or q > 200 chars", async () => {
    const typeRes = await app.request("/api/search?q=test&type=invalid")
    expect(typeRes.status).toBe(400)
    expect(((await typeRes.json()) as { error: string }).error).toBe(
      "Invalid search type"
    )

    const pageRes = await app.request("/api/search?q=test&page=101")
    expect(pageRes.status).toBe(400)

    const pageSizeRes = await app.request("/api/search?q=test&pageSize=51")
    expect(pageSizeRes.status).toBe(400)

    const longQueryRes = await app.request(`/api/search?q=${"a".repeat(201)}`)
    expect(longQueryRes.status).toBe(400)
  })

  it("GET /api/search with empty query returns 0 counts, matchMode fts, and null pagination", async () => {
    const res = await app.request("/api/search?q=")
    expect(res.status).toBe(200)
    const body = (await res.json()) as SearchResponse
    expect(body.query).toBe("")
    expect(body.type).toBe("all")
    expect(body.matchMode).toBe("fts")
    expect(body.pagination).toBeNull()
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

  it("GET /api/search matches Course Material title and Question body via FTS case-insensitively", async () => {
    const fx = await seedSearchFixture("srch_case")

    const matRes = await app.request(
      `/api/search?q=${encodeURIComponent(`QUANTUM COMPUTING GUIDE ${fx.token.toUpperCase()}`)}`
    )
    expect(matRes.status).toBe(200)
    const matBody = (await matRes.json()) as SearchResponse
    expect(matBody.matchMode).toBe("fts")
    expect(matBody.counts?.courseMaterials).toBe(1)
    expect(matBody.courseMaterials[0]?.id).toBe(fx.materialCs.id)

    const qRes = await app.request(
      `/api/search?q=${encodeURIComponent(`NoRmAlIsInG EiGeNvEcToRs ${fx.token.toUpperCase()}`)}`
    )
    expect(qRes.status).toBe(200)
    const qBody = (await qRes.json()) as SearchResponse
    expect(qBody.matchMode).toBe("fts")
    expect(qBody.counts?.questions).toBe(1)
    expect(qBody.questions[0]?.id).toBe(fx.questionMath.id)
  })

  it("GET /api/search matches linked Course code and code prefix for Course Materials, Questions, and Courses", async () => {
    const fx = await seedSearchFixture("srch_code")

    const exactRes = await app.request(
      `/api/search?q=${encodeURIComponent(fx.courseCs.code.toLowerCase())}`
    )
    expect(exactRes.status).toBe(200)
    const exactBody = (await exactRes.json()) as SearchResponse
    expect(exactBody.matchMode).toBe("fts")
    expect(exactBody.pagination).toBeNull()
    expect(exactBody.counts?.all).toBe(3)
    expect(exactBody.counts?.courseMaterials).toBe(1)
    expect(exactBody.counts?.questions).toBe(1)
    expect(exactBody.counts?.courses).toBe(1)
    expect(exactBody.courseMaterials[0]?.id).toBe(fx.materialCs.id)
    expect(exactBody.questions[0]?.id).toBe(fx.questionCs.id)
    expect(exactBody.courses[0]?.id).toBe(fx.courseCs.id)

    // Anchored prefix match on course.code (dropping trailing characters)
    const prefix = fx.courseCs.code.slice(0, fx.courseCs.code.length - 2)
    const prefixRes = await app.request(
      `/api/search?q=${encodeURIComponent(prefix.toLowerCase())}`
    )
    expect(prefixRes.status).toBe(200)
    const prefixBody = (await prefixRes.json()) as SearchResponse
    expect(prefixBody.matchMode).toBe("fts")
    expect(prefixBody.courses.some((c) => c.id === fx.courseCs.id)).toBe(true)
    expect(
      prefixBody.courseMaterials.some((m) => m.id === fx.materialCs.id)
    ).toBe(true)
    expect(prefixBody.questions.some((q) => q.id === fx.questionCs.id)).toBe(
      true
    )
  })

  it("GET /api/search falls back to trigram similarity and returns matchMode fuzzy for minor typos", async () => {
    const scope = createTestScope("srch_fuzzy")
    const uni = await seedUniversity({ scope })
    const dept = await seedDepartment({ scope, universityId: uni.id })
    const crs = await seedCourse({
      scope,
      universityId: uni.id,
      departmentId: dept.id,
      name: `Electromagnetism ${scope.suffix}`,
      codeTag: "EM",
    })
    const student = await seedStudent({ scope })
    const mat = await seedCourseMaterial({
      scope,
      courseId: crs.id,
      userId: student.id,
      title: `Thermodynamics Fundamentals ${scope.suffix}`,
    })

    // Deliberate typo that English FTS cannot stem-match (length >= 3)
    const typoRes = await app.request(
      `/api/search?q=${encodeURIComponent(`Thermodynammics Fundamntals ${scope.suffix}`)}&type=course-materials`
    )
    expect(typoRes.status).toBe(200)
    const typoBody = (await typoRes.json()) as SearchResponse
    expect(typoBody.matchMode).toBe("fuzzy")
    expect(typoBody.courseMaterials.some((m) => m.id === mat.id)).toBe(true)
  })

  it("GET /api/search paginates individual tabs and skips cross-tab counts on page > 1", async () => {
    const scope = createTestScope("srch_page")
    const token = `pgtok${scope.suffix.replaceAll("_", "")}`
    const uni = await seedUniversity({ scope })
    const dept = await seedDepartment({ scope, universityId: uni.id })
    const crs = await seedCourse({
      scope,
      universityId: uni.id,
      departmentId: dept.id,
      name: `Pagination Course ${token}`,
      codeTag: "PG",
    })
    const student = await seedStudent({ scope })

    await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        seedCourseMaterial({
          scope,
          courseId: crs.id,
          userId: student.id,
          label: `m_${idx}`,
          title: `Pagination Material ${idx + 1} ${token}`,
        })
      )
    )

    const page1Res = await app.request(
      `/api/search?q=${encodeURIComponent(token)}&type=course-materials&page=1&pageSize=2`
    )
    expect(page1Res.status).toBe(200)
    const page1 = (await page1Res.json()) as SearchResponse
    expect(page1.counts).not.toBeNull()
    expect(page1.counts?.courseMaterials).toBe(5)
    expect(page1.courseMaterials).toHaveLength(2)
    expect(page1.pagination).toEqual({
      page: 1,
      pageSize: 2,
      total: 5,
      totalPages: 3,
      hasMore: true,
      isTotalCapped: false,
    })

    const page2Res = await app.request(
      `/api/search?q=${encodeURIComponent(token)}&type=course-materials&page=2&pageSize=2`
    )
    expect(page2Res.status).toBe(200)
    const page2 = (await page2Res.json()) as SearchResponse
    expect(page2.counts).toBeNull()
    expect(page2.courseMaterials).toHaveLength(2)
    expect(page2.pagination).toEqual({
      page: 2,
      pageSize: 2,
      total: 5,
      totalPages: 3,
      hasMore: true,
      isTotalCapped: false,
    })
  })

  it("GET /api/search applies tab-specific filters including unanswered and ignores them on type=all", async () => {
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

    const unansweredCsRes = await app.request(
      `/api/search?q=${code}&type=questions&unanswered=true`
    )
    expect(unansweredCsRes.status).toBe(200)
    const unansweredCsBody = (await unansweredCsRes.json()) as SearchResponse
    expect(unansweredCsBody.questions).toHaveLength(0)

    const unansweredMathRes = await app.request(
      `/api/search?q=${encodeURIComponent(fx.courseMath.code)}&type=questions&unanswered=true`
    )
    expect(unansweredMathRes.status).toBe(200)
    const unansweredMathBody =
      (await unansweredMathRes.json()) as SearchResponse
    expect(unansweredMathBody.questions).toHaveLength(1)
    expect(unansweredMathBody.questions[0]?.id).toBe(fx.questionMath.id)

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
      expect(body.counts).not.toBeNull()
      expect(body.counts?.all).toBe(
        (body.counts?.courseMaterials ?? 0) +
          (body.counts?.questions ?? 0) +
          (body.counts?.courses ?? 0)
      )
      expect(Array.isArray(body.courseMaterials)).toBe(true)
      expect(Array.isArray(body.questions)).toBe(true)
      expect(Array.isArray(body.courses)).toBe(true)
    }
  })
})
